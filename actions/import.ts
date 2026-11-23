"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseCsv, csvHeaders } from "@/lib/csv-parse";
import {
  dedupeOctoparseRows,
  defaultListNameFromFileName,
  isOctoparseGbpCsv,
  parseOctoparseRows,
  scoreOctoparseRows,
  normalizePhone,
  normalizeText,
} from "@/lib/lead-scoring";
import type { HeatRank, Lead } from "@/types/database";

type ComplianceFields = "email_source" | "ad_refusal" | "opted_out_at" | "email_source_note";

export type ImportRow = Omit<
  Lead,
  "id" | "customer_no" | "created_at" | "updated_at" | ComplianceFields
> &
  Partial<Pick<Lead, ComplianceFields>>;

export interface ImportResult {
  inserted: number;
  skipped: number;
  batchDupes: number;
  dbDupes: number;
  scored: number;
  siteFetched: number;
  listName: string | null;
  totalRaw: number;
  rankA: number;
  rankB: number;
  rankC: number;
  rankAInserted: number;
  rankBInserted: number;
  rankCInserted: number;
  listNames: string[];
}

interface RankCounts {
  rankA: number;
  rankB: number;
  rankC: number;
}

interface ImportLogPayload {
  source_type: "standard" | "octoparse";
  file_name?: string;
  total_raw: number;
  csv_dupes: number;
  processed: number;
  inserted: number;
  db_dupes: number;
  rank_a: number;
  rank_b: number;
  rank_c: number;
  rank_a_inserted: number;
  rank_b_inserted: number;
  rank_c_inserted: number;
  site_fetched: number;
  list_names: string[];
  imported_by?: string;
}

function countRanksFromHeat(rows: ImportRow[]): RankCounts {
  return {
    rankA: rows.filter((r) => r.heat_rank === "A").length,
    rankB: rows.filter((r) => r.heat_rank === "B").length,
    rankC: rows.filter((r) => r.heat_rank === "C").length,
  };
}

function countRanksFromScored(
  rows: { rank: "A" | "B" | "C" }[]
): RankCounts {
  return {
    rankA: rows.filter((r) => r.rank === "A").length,
    rankB: rows.filter((r) => r.rank === "B").length,
    rankC: rows.filter((r) => r.rank === "C").length,
  };
}

function uniqueListNames(rows: ImportRow[]): string[] {
  return [...new Set(rows.map((r) => r.list_name).filter(Boolean) as string[])].sort(
    (a, b) => a.localeCompare(b, "ja")
  );
}

async function saveImportLog(payload: ImportLogPayload) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.from("import_logs").insert({
    ...payload,
    imported_by: user?.email ?? null,
  });

  // テーブル未作成でもインポート自体は成功させる
  if (error) {
    console.error("import_logs save failed:", error.message);
    return;
  }
  revalidatePath("/imports");
}

function dedupeImportRows(rows: ImportRow[]): { unique: ImportRow[]; removed: number } {
  const seenPhones = new Set<string>();
  const seenNameAddr = new Set<string>();
  const unique: ImportRow[] = [];

  for (const row of rows) {
    const phone = normalizePhone(row.phone ?? "");
    if (phone) {
      if (seenPhones.has(phone)) continue;
      seenPhones.add(phone);
      unique.push(row);
      continue;
    }
    const key = `${normalizeText(row.company_name).toLowerCase()}|${normalizeText(row.address ?? "").toLowerCase()}`;
    if (seenNameAddr.has(key)) continue;
    seenNameAddr.add(key);
    unique.push(row);
  }

  return { unique, removed: rows.length - unique.length };
}

export async function bulkImportLeads(
  rows: ImportRow[],
  logMeta?: Omit<ImportLogPayload, "inserted" | "db_dupes" | "processed" | "csv_dupes" | "rank_a_inserted" | "rank_b_inserted" | "rank_c_inserted"> & {
    csv_dupes?: number;
    processed?: number;
    rank_a?: number;
    rank_b?: number;
    rank_c?: number;
  }
): Promise<ImportResult> {
  const empty: ImportResult = {
    inserted: 0,
    skipped: 0,
    batchDupes: 0,
    dbDupes: 0,
    scored: 0,
    siteFetched: 0,
    listName: null,
    totalRaw: rows.length,
    rankA: 0,
    rankB: 0,
    rankC: 0,
    rankAInserted: 0,
    rankBInserted: 0,
    rankCInserted: 0,
    listNames: [],
  };

  if (rows.length === 0) return empty;

  const supabase = await createClient();
  const { unique: batchUnique, removed: batchDupes } = dedupeImportRows(rows);
  const processedRanks = countRanksFromHeat(batchUnique);

  const existingPhoneSet = new Set<string>();
  const { data: existingLeads } = await supabase
    .from("leads")
    .select("phone, company_name, address")
    .not("phone", "is", null);

  (existingLeads ?? []).forEach((r) => {
    const p = normalizePhone(r.phone);
    if (p) existingPhoneSet.add(p);
  });

  const existingNameAddr = new Set(
    (existingLeads ?? []).map(
      (r) =>
        `${normalizeText(r.company_name).toLowerCase()}|${normalizeText(r.address ?? "").toLowerCase()}`
    )
  );

  const toInsert = batchUnique.filter((row) => {
    const phone = normalizePhone(row.phone ?? "");
    if (phone && existingPhoneSet.has(phone)) return false;
    if (!phone) {
      const key = `${normalizeText(row.company_name).toLowerCase()}|${normalizeText(row.address ?? "").toLowerCase()}`;
      if (existingNameAddr.has(key)) return false;
    }
    return true;
  });

  const dbDupes = batchUnique.length - toInsert.length;
  const skipped = batchDupes + dbDupes;
  const insertedRanks = countRanksFromHeat(toInsert);
  const listNames = uniqueListNames(rows);

  const result: ImportResult = {
    inserted: 0,
    skipped,
    batchDupes,
    dbDupes,
    scored: logMeta?.processed ?? batchUnique.length,
    siteFetched: logMeta?.site_fetched ?? 0,
    listName: listNames[0] ?? null,
    totalRaw: logMeta?.total_raw ?? rows.length,
    rankA: logMeta?.rank_a ?? processedRanks.rankA,
    rankB: logMeta?.rank_b ?? processedRanks.rankB,
    rankC: logMeta?.rank_c ?? processedRanks.rankC,
    rankAInserted: insertedRanks.rankA,
    rankBInserted: insertedRanks.rankB,
    rankCInserted: insertedRanks.rankC,
    listNames,
  };

  if (toInsert.length > 0) {
    const INSERT_BATCH = 200;
    for (let i = 0; i < toInsert.length; i += INSERT_BATCH) {
      const chunk = toInsert.slice(i, i + INSERT_BATCH);
      const { data, error } = await supabase.from("leads").insert(chunk).select("id");
      if (error) throw new Error(error.message);
      result.inserted += data?.length ?? 0;
    }
  }

  revalidatePath("/leads");
  revalidatePath("/lists");

  if (logMeta) {
    await saveImportLog({
      source_type: logMeta.source_type,
      file_name: logMeta.file_name,
      total_raw: logMeta.total_raw ?? rows.length,
      csv_dupes: (logMeta.csv_dupes ?? 0) + batchDupes,
      processed: logMeta.processed ?? batchUnique.length,
      inserted: result.inserted,
      db_dupes: dbDupes,
      rank_a: result.rankA,
      rank_b: result.rankB,
      rank_c: result.rankC,
      rank_a_inserted: result.rankAInserted,
      rank_b_inserted: result.rankBInserted,
      rank_c_inserted: result.rankCInserted,
      site_fetched: logMeta.site_fetched ?? 0,
      list_names: listNames,
    });
  }

  return result;
}

export async function importOctoparseCsv(
  csvText: string,
  fileName: string,
  options: { fetchSites?: boolean } = {}
): Promise<ImportResult> {
  const rows = parseCsv(csvText);
  if (rows.length < 2) throw new Error("CSV にデータ行がありません");

  const headers = csvHeaders(rows);
  if (!isOctoparseGbpCsv(headers)) {
    throw new Error("Octoparse（Googleマップ）形式の CSV ではありません");
  }

  const rawRows = parseOctoparseRows(headers, rows.slice(1));
  if (rawRows.length === 0) throw new Error("有効なデータ行がありません");

  const { unique, removed: csvDupesFromOcto } = dedupeOctoparseRows(rawRows);
  const defaultListName = defaultListNameFromFileName(fileName);
  const fetchSites = options.fetchSites ?? false;
  const maxSiteFetches = fetchSites ? Math.min(unique.length, 50) : 0;

  const scored = await scoreOctoparseRows(unique, {
    fetchSites: fetchSites && maxSiteFetches > 0,
    maxSiteFetches,
    siteDelayMs: 500,
  });

  const scoredRanks = countRanksFromScored(scored);

  const importRows: ImportRow[] = scored.map((s) => ({
    company_name: s.company_name,
    representative_name: null,
    position: null,
    phone: s.phone,
    email: null,
    website: s.website,
    contact_form_url: s.website,
    google_maps_url: s.google_maps_url,
    instagram_url: null,
    prefecture: s.prefecture,
    address: s.address,
    industry: s.industry,
    status: s.status,
    heat_rank: s.heat_rank as HeatRank | null,
    primary_channel: null,
    recall_date: null,
    recall_time: null,
    next_action_date: null,
    next_action_note: null,
    list_name: s.list_name || defaultListName,
    assigned_to: null,
    notes: s.notes,
  }));

  return bulkImportLeads(importRows, {
    source_type: "octoparse",
    file_name: fileName,
    total_raw: rawRows.length,
    csv_dupes: csvDupesFromOcto,
    processed: scored.length,
    rank_a: scoredRanks.rankA,
    rank_b: scoredRanks.rankB,
    rank_c: scoredRanks.rankC,
    site_fetched: fetchSites ? maxSiteFetches : 0,
    list_names: uniqueListNames(importRows),
  });
}

export async function importStandardCsvWithLog(
  rows: ImportRow[],
  fileName: string
): Promise<ImportResult> {
  return bulkImportLeads(rows, {
    source_type: "standard",
    file_name: fileName,
    total_raw: rows.length,
    csv_dupes: 0,
    processed: rows.length,
    rank_a: 0,
    rank_b: 0,
    rank_c: 0,
    site_fetched: 0,
    list_names: uniqueListNames(rows),
  });
}
