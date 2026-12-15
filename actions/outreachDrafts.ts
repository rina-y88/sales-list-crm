"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getOutreachBlockReasons } from "@/lib/outreach-guard";
import { buildSignature } from "@/lib/outreach-templates";
import { decideEntry, isMedicalIndustry } from "@/lib/outreach-entry";
import { fetchSiteText } from "@/lib/site-text";
import { findContactFormUrl } from "@/lib/contact-form-finder";
import { findAdRefusal, type AdRefusalHit } from "@/lib/ad-refusal";
import {
  checkPageForAdRefusal,
  saveAdRefusal,
  scanPagesForAdRefusal,
} from "@/lib/ad-refusal-server";
import { generateSalesDraft, hasAnthropicKey, SalesDraftError } from "@/lib/ai/sales-draft";
import { createOutreachLog } from "@/actions/outreachLogs";
import { DRAFT_STEP_MIN_DAYS, MISESHIRUBE_LINE_URL } from "@/lib/constants";
import type {
  DraftChannel,
  DraftEntry,
  DraftObservation,
  OutreachDraft,
  OutreachLog,
} from "@/types/database";

export type DraftResult =
  | { ok: true; draft: OutreachDraft; foundContactFormUrl?: string }
  | {
      ok: false;
      reason: string;
      /** 今回「営業お断り」を自動でチェックしたときの根拠 */
      adRefusalNote?: string;
      foundContactFormUrl?: string;
    };

export type PendingDraft = OutreachDraft & {
  leads: { company_name: string; contact_form_url: string | null; email: string | null } | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const PLACEHOLDER_RE = /\{\{|\}\}/;

function revalidateDraftPaths(leadId: string) {
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/drafts");
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// -------------------- 取得 --------------------

export async function getDraftsForLead(leadId: string): Promise<OutreachDraft[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("outreach_drafts")
    .select("*")
    .eq("lead_id", leadId)
    .neq("status", "discarded")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as OutreachDraft[];
}

export async function getPendingDrafts(): Promise<PendingDraft[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("outreach_drafts")
    .select("*, leads(company_name, contact_form_url, email)")
    .eq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as PendingDraft[];
}

/** 送信記録がまだ作られていない draft / approved の下書きがあるか */
async function hasOpenDraft(
  supabase: Awaited<ReturnType<typeof createClient>>,
  leadId: string,
  sentDraftIds: Set<string>
): Promise<boolean> {
  const { data } = await supabase
    .from("outreach_drafts")
    .select("id")
    .eq("lead_id", leadId)
    .in("status", ["draft", "approved"]);
  return (data ?? []).some((d) => !sentDraftIds.has(d.id));
}

// -------------------- 作成 --------------------

/** 1件のリードについて、AIで下書きを作る（止まる場合は理由を返す） */
export async function createDraftForLead(
  leadId: string,
  options: { entry?: DraftEntry } = {}
): Promise<DraftResult> {
  const supabase = await createClient();

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select(
      "id, company_name, industry, prefecture, representative_name, email, email_source, contact_form_url, website, opted_out_at, ad_refusal"
    )
    .eq("id", leadId)
    .single();
  if (leadError || !lead) return { ok: false, reason: "リードが見つかりません" };

  // 1. 送信ガード（配信停止・営業お断り）
  const baseBlocks = getOutreachBlockReasons(lead, "form");
  if (baseBlocks.length > 0) return { ok: false, reason: baseBlocks.join(" / ") };

  async function stopForAdRefusal(hit: AdRefusalHit): Promise<DraftResult> {
    let adRefusalNote: string | undefined;
    try {
      adRefusalNote = await saveAdRefusal(supabase, leadId, hit, "AI下書き");
      revalidatePath(`/leads/${leadId}`);
      revalidatePath("/leads");
    } catch {
      // チェックを保存できなくても、下書きは作らない
    }
    return {
      ok: false,
      reason: `サイトに営業お断りの記載があるため作りません（「${hit.snippet}」）。「営業お断り」にチェックを入れました`,
      adRefusalNote,
      foundContactFormUrl,
    };
  }

  // 2. 何通目か
  const { data: logs, error: logsError } = await supabase
    .from("outreach_logs")
    .select("id, sent_at, reply_received, draft_id")
    .eq("lead_id", leadId)
    .order("sent_at", { ascending: false });
  if (logsError) return { ok: false, reason: logsError.message };

  const sent = (logs ?? []) as Pick<OutreachLog, "id" | "sent_at" | "reply_received" | "draft_id">[];
  if (sent.some((l) => l.reply_received)) {
    return { ok: false, reason: "返信ありのため作りません" };
  }
  if (sent.length >= 3) {
    return { ok: false, reason: "シナリオ完了（すでに3通送信済み）" };
  }
  const step = sent.length + 1;
  const minDays = DRAFT_STEP_MIN_DAYS[step];
  if (minDays && sent[0]) {
    const elapsed = (Date.now() - new Date(sent[0].sent_at).getTime()) / DAY_MS;
    if (elapsed < minDays) {
      const nextDate = new Date(new Date(sent[0].sent_at).getTime() + minDays * DAY_MS);
      return {
        ok: false,
        reason: `${step}通目は前回送信から${minDays}日以上あけます（${nextDate.toLocaleDateString("ja-JP")}以降）`,
      };
    }
  }

  const sentDraftIds = new Set(sent.map((l) => l.draft_id).filter((v): v is string => !!v));
  if (await hasOpenDraft(supabase, leadId, sentDraftIds)) {
    return { ok: false, reason: "未送信の下書きがあります（承認・破棄してから作ってください）" };
  }

  // 4. チャネル
  let channel: DraftChannel | null = null;
  let foundContactFormUrl: string | undefined;
  let refusal: AdRefusalHit | null = null;
  if (lead.email?.trim() && lead.email_source) channel = "email";
  else if (lead.contact_form_url?.trim()) channel = "form";
  else if (lead.website?.trim()) {
    // フォームURLが空なら、サイトから探して保存してから続ける
    const found = await findContactFormUrl(lead.website, 20_000, (page) => {
      refusal ??= checkPageForAdRefusal(page);
    }).catch(() => null);
    if (found) {
      await supabase.from("leads").update({ contact_form_url: found.url }).eq("id", leadId);
      lead.contact_form_url = found.url;
      foundContactFormUrl = found.url;
      channel = "form";
    }
  }
  if (!channel) {
    if (refusal) return stopForAdRefusal(refusal);
    return {
      ok: false,
      reason: "送り先がありません（メールアドレス＋取得元、または問い合わせフォームURLが必要。サイトからもフォームが見つかりませんでした）",
    };
  }
  const channelBlocks = getOutreachBlockReasons(lead, channel);
  if (channelBlocks.length > 0) return { ok: false, reason: channelBlocks.join(" / ") };

  // 3. 入口
  const entry: DraftEntry = options.entry ?? decideEntry(lead.industry);
  if (entry === "miseshirube" && isMedicalIndustry(lead.industry)) {
    return { ok: false, reason: "医療機関には、みせしるべの文面は使いません" };
  }
  if (entry === "miseshirube" && !MISESHIRUBE_LINE_URL) {
    return { ok: false, reason: "みせしるべのLINE URLが未設定です（lib/constants.ts）" };
  }

  if (!hasAnthropicKey()) {
    return { ok: false, reason: "APIキーが未設定です（ANTHROPIC_API_KEY）" };
  }

  // 5. 相手のサイトを読む（取れなければ空で続行）。営業お断りの記載があれば作らない
  const [site, formPageRefusal] = await Promise.all([
    fetchSiteText(lead.website),
    !refusal && channel === "form" && !foundContactFormUrl
      ? scanPagesForAdRefusal([lead.contact_form_url])
      : Promise.resolve(null),
  ]);
  const siteSnippet = site ? findAdRefusal(site.text) : null;
  refusal ??= siteSnippet && site ? { snippet: siteSnippet, url: site.url } : formPageRefusal;
  if (refusal) return stopForAdRefusal(refusal);

  // 6. Claude で下書き
  const rep = lead.representative_name?.trim();
  const addressee = `${lead.company_name}\n${rep ? `${rep} 様` : "ご担当者様"}`;

  let generated;
  try {
    generated = await generateSalesDraft({
      companyName: lead.company_name,
      industry: lead.industry,
      prefecture: lead.prefecture,
      addressee,
      step,
      entry,
      channel,
      lineUrl: MISESHIRUBE_LINE_URL,
      site,
    });
  } catch (err) {
    if (err instanceof SalesDraftError) return { ok: false, reason: err.message };
    return { ok: false, reason: `下書きの作成に失敗しました：${errorMessage(err)}` };
  }

  // サイトが取れなかったときは observations を空にする。取れたときも取得URL以外は捨てる
  const observations: DraftObservation[] = site
    ? generated.observations.filter((o) => o.fact.trim() && o.source_url === site.url)
    : [];

  const subject = channel === "form" ? null : generated.subject;
  const body = `${generated.body}\n\n${buildSignature()}`;

  // 7. 差し込み残りチェック
  if (PLACEHOLDER_RE.test(body) || (subject && PLACEHOLDER_RE.test(subject))) {
    const reason = "本文に {{ }} の差し込みが残っていたため保存しませんでした";
    await supabase.from("outreach_drafts").insert({
      lead_id: leadId,
      step,
      entry,
      channel,
      subject,
      body,
      observations,
      status: "discarded",
      model: generated.model,
      error: reason,
    });
    return { ok: false, reason };
  }

  // 8. 保存
  const { data: draft, error: insertError } = await supabase
    .from("outreach_drafts")
    .insert({
      lead_id: leadId,
      step,
      entry,
      channel,
      subject,
      body,
      observations,
      status: "draft",
      model: generated.model,
    })
    .select()
    .single();
  if (insertError) return { ok: false, reason: insertError.message };

  revalidateDraftPaths(leadId);
  return { ok: true, draft: draft as OutreachDraft, foundContactFormUrl };
}

// -------------------- 更新 --------------------

async function loadDraft(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("outreach_drafts").select("*").eq("id", id).single();
  if (error || !data) throw new Error("下書きが見つかりません");
  return { supabase, draft: data as OutreachDraft };
}

function validateContent(subject: string | null, body: string): string | null {
  if (!body.trim()) return "本文が空です";
  if (PLACEHOLDER_RE.test(body) || (subject && PLACEHOLDER_RE.test(subject))) {
    return "本文に {{ }} の差し込みが残っています";
  }
  return null;
}

export async function saveDraftContent(
  id: string,
  content: { subject: string | null; body: string }
): Promise<DraftResult> {
  try {
    const { supabase, draft } = await loadDraft(id);
    const problem = validateContent(content.subject, content.body);
    if (problem) return { ok: false, reason: problem };
    const { data, error } = await supabase
      .from("outreach_drafts")
      .update({ subject: content.subject, body: content.body })
      .eq("id", id)
      .select()
      .single();
    if (error) return { ok: false, reason: error.message };
    revalidateDraftPaths(draft.lead_id);
    return { ok: true, draft: data as OutreachDraft };
  } catch (err) {
    return { ok: false, reason: errorMessage(err) };
  }
}

/** 承認（編集中の件名・本文も一緒に保存する） */
export async function approveDraft(
  id: string,
  content?: { subject: string | null; body: string }
): Promise<DraftResult> {
  try {
    const { supabase, draft } = await loadDraft(id);
    const subject = content ? content.subject : draft.subject;
    const body = content ? content.body : draft.body ?? "";
    const problem = validateContent(subject, body);
    if (problem) return { ok: false, reason: problem };

    const { data: lead } = await supabase
      .from("leads")
      .select("opted_out_at, ad_refusal, email_source")
      .eq("id", draft.lead_id)
      .single();
    const blocks = lead ? getOutreachBlockReasons(lead, draft.channel) : ["リードが見つかりません"];
    if (blocks.length > 0) return { ok: false, reason: blocks.join(" / ") };

    const { data, error } = await supabase
      .from("outreach_drafts")
      .update({ subject, body, status: "approved" })
      .eq("id", id)
      .select()
      .single();
    if (error) return { ok: false, reason: error.message };
    revalidateDraftPaths(draft.lead_id);
    return { ok: true, draft: data as OutreachDraft };
  } catch (err) {
    return { ok: false, reason: errorMessage(err) };
  }
}

export async function discardDraft(id: string): Promise<DraftResult> {
  try {
    const { supabase, draft } = await loadDraft(id);
    const { data, error } = await supabase
      .from("outreach_drafts")
      .update({ status: "discarded" })
      .eq("id", id)
      .select()
      .single();
    if (error) return { ok: false, reason: error.message };
    revalidateDraftPaths(draft.lead_id);
    return { ok: true, draft: data as OutreachDraft };
  } catch (err) {
    return { ok: false, reason: errorMessage(err) };
  }
}

/** 作り直す：今の下書きを破棄して、同じ入口でもう一度作る */
export async function regenerateDraft(id: string, entry?: DraftEntry): Promise<DraftResult> {
  let leadId: string;
  let currentEntry: DraftEntry;
  try {
    const { supabase, draft } = await loadDraft(id);
    leadId = draft.lead_id;
    currentEntry = draft.entry;
    const { error } = await supabase
      .from("outreach_drafts")
      .update({ status: "discarded" })
      .eq("id", id);
    if (error) return { ok: false, reason: error.message };
  } catch (err) {
    return { ok: false, reason: errorMessage(err) };
  }
  return createDraftForLead(leadId, { entry: entry ?? currentEntry });
}

/** 実際に送ったあと：送信記録を作り、下書きとひもづける（フェーズ1のガードを通る） */
export async function markDraftSent(
  id: string
): Promise<{ ok: true; log: OutreachLog } | { ok: false; reason: string }> {
  try {
    const { supabase, draft } = await loadDraft(id);
    if (draft.status !== "approved") {
      return { ok: false, reason: "承認済みの下書きだけ送信済みにできます" };
    }
    const { data: existing } = await supabase
      .from("outreach_logs")
      .select("id")
      .eq("draft_id", id)
      .limit(1);
    if (existing && existing.length > 0) {
      return { ok: false, reason: "この下書きはすでに送信済みとして記録されています" };
    }
    const log = await createOutreachLog(draft.lead_id, {
      channel: draft.channel,
      subject: draft.subject,
      body: draft.body,
      draft_id: draft.id,
    });
    revalidateDraftPaths(draft.lead_id);
    return { ok: true, log };
  } catch (err) {
    return { ok: false, reason: errorMessage(err) };
  }
}

/** 下書きのうち、送信記録にひもづいているものの id */
export async function getSentDraftIds(leadId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("outreach_logs")
    .select("draft_id")
    .eq("lead_id", leadId)
    .not("draft_id", "is", null);
  return (data ?? []).map((d) => d.draft_id as string);
}
