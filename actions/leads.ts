"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ensureStaffInList } from "@/lib/call-analytics";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import type { Lead, LeadsSearchParams, ListSummary, OutreachLog } from "@/types/database";

const PER_PAGE = 30;

export async function getLeads(params: LeadsSearchParams = {}) {
  const supabase = await createClient();
  const {
    company_name,
    phone,
    prefecture,
    status,
    industry,
    list_name,
    show_archived = false,
    page = 1,
    per_page = PER_PAGE,
    sort_by = "customer_no",
    sort_order = "asc",
  } = params;

  let query = supabase.from("leads").select("*", { count: "exact" });

  // 対象外は通常非表示（アーカイブ）
  if (!show_archived) {
    query = query.neq("status", "対象外");
  }

  if (company_name) {
    query = query.ilike("company_name", `%${company_name}%`);
  }
  if (phone) {
    query = query.ilike("phone", `%${phone}%`);
  }
  if (prefecture) {
    query = query.eq("prefecture", prefecture);
  }
  if (status) {
    query = query.eq("status", status);
  }
  if (industry) {
    query = query.eq("industry", industry);
  }
  if (list_name) {
    query = query.eq("list_name", list_name);
  }

  const from = (page - 1) * per_page;
  const to = from + per_page - 1;

  const { data, error, count } = await query
    .order(sort_by as string, { ascending: sort_order === "asc" })
    .range(from, to);

  if (error) throw new Error(error.message);

  return { leads: (data ?? []) as Lead[], total: count ?? 0, page, per_page };
}

export async function getLead(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .select("*, call_logs(*)")
    .eq("id", id)
    .order("occurred_at", { referencedTable: "call_logs", ascending: false })
    .single();

  if (error) throw new Error(error.message);

  let outreach_logs: OutreachLog[] = [];
  const { data: logs, error: outreachError } = await supabase
    .from("outreach_logs")
    .select("*")
    .eq("lead_id", id)
    .order("sent_at", { ascending: false });

  if (!outreachError) {
    outreach_logs = (logs ?? []) as OutreachLog[];
  }

  return { ...data, outreach_logs };
}

export async function createLead(formData: Partial<Lead>) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .insert(formData)
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/leads");
  return data as Lead;
}

export async function updateLead(id: string, formData: Partial<Lead>) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("leads")
    .update(formData)
    .eq("id", id);

  if (error) throw new Error(error.message);
  revalidatePath("/leads");
  revalidatePath(`/leads/${id}`);
}

export async function deleteLead(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("leads").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

export async function getDistinctStaff(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("leads")
    .select("assigned_to")
    .not("assigned_to", "is", null)
    .neq("assigned_to", "");
  const unique = [...new Set((data ?? []).map((r) => r.assigned_to as string))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "ja"));
  return ensureStaffInList(unique);
}

export async function getDistinctListNames(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("leads")
    .select("list_name")
    .not("list_name", "is", null)
    .neq("list_name", "");
  return [...new Set((data ?? []).map((r) => r.list_name as string))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "ja"));
}

export async function getListSummaries(): Promise<ListSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .select("list_name, updated_at")
    .not("list_name", "is", null)
    .neq("list_name", "")
    .neq("status", "対象外");

  if (error) throw new Error(error.message);

  const map = new Map<string, { count: number; latest_updated: string }>();
  for (const row of data ?? []) {
    const name = row.list_name as string;
    const updatedAt = row.updated_at as string;
    const existing = map.get(name);
    if (!existing) {
      map.set(name, { count: 1, latest_updated: updatedAt });
    } else {
      existing.count += 1;
      if (updatedAt > existing.latest_updated) {
        existing.latest_updated = updatedAt;
      }
    }
  }

  return [...map.entries()]
    .map(([list_name, { count, latest_updated }]) => ({
      list_name,
      count,
      latest_updated,
    }))
    .sort((a, b) => a.list_name.localeCompare(b.list_name, "ja"));
}

export async function getDistinctIndustries(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("leads")
    .select("industry")
    .not("industry", "is", null)
    .neq("industry", "");
  const unique = [...new Set((data ?? []).map((r) => r.industry as string))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "ja"));
  return unique;
}

// カーソル方式：customer_no を基準に前後1件を直接取得
export async function getAdjacentLeadIds(
  currentId: string,
  params: LeadsSearchParams = {}
) {
  const supabase = await createClient();
  const { company_name, phone, prefecture, status, industry, list_name } = params;

  // 現在のリードの customer_no を取得
  const { data: current } = await supabase
    .from("leads")
    .select("customer_no")
    .eq("id", currentId)
    .single();

  const currentNo = current?.customer_no as number | null;

  // 共通フィルターを適用するヘルパー
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function applyFilters(q: any) {
    q = q.neq("status", "対象外");
    if (company_name) q = q.ilike("company_name", `%${company_name}%`);
    if (phone)        q = q.ilike("phone", `%${phone}%`);
    if (prefecture)   q = q.eq("prefecture", prefecture);
    if (status)       q = q.eq("status", status);
    if (industry)     q = q.eq("industry", industry);
    if (list_name)    q = q.eq("list_name", list_name);
    return q;
  }

  if (currentNo == null) {
    // customer_no が未設定のリードは位置不明として両隣 null
    return { prevId: null, nextId: null, position: 0, total: 0 };
  }

  const [prevRes, nextRes, totalRes, posRes] = await Promise.all([
    // 前：customer_no が小さい中で最大のもの
    applyFilters(supabase.from("leads").select("id").lt("customer_no", currentNo))
      .order("customer_no", { ascending: false })
      .limit(1),

    // 次：customer_no が大きい中で最小のもの
    applyFilters(supabase.from("leads").select("id").gt("customer_no", currentNo))
      .order("customer_no", { ascending: true })
      .limit(1),

    // 全件数
    applyFilters(supabase.from("leads").select("id", { count: "exact", head: true })),

    // 現在の位置（自分より小さい件数 + 1）
    applyFilters(
      supabase.from("leads").select("id", { count: "exact", head: true })
        .lte("customer_no", currentNo)
    ),
  ]);

  return {
    prevId: (prevRes.data?.[0]?.id as string) ?? null,
    nextId: (nextRes.data?.[0]?.id as string) ?? null,
    position: posRes.count ?? 0,
    total: totalRes.count ?? 0,
  };
}
