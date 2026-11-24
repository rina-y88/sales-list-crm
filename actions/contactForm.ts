"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { findContactFormUrl } from "@/lib/contact-form-finder";

export type FindFormResult =
  | { ok: true; url: string; verified: boolean; alreadySet: boolean }
  | { ok: false; reason: string };

/**
 * リードのWebサイトから問い合わせフォームURLを探して保存する。
 * すでにフォームURLが入っているリードは上書きしない。
 * websiteOverride：詳細画面で未保存のWebサイト欄の値を使うとき
 */
export async function findContactFormForLead(
  leadId: string,
  websiteOverride?: string | null
): Promise<FindFormResult> {
  const supabase = await createClient();
  const { data: lead, error } = await supabase
    .from("leads")
    .select("id, website, contact_form_url")
    .eq("id", leadId)
    .single();
  if (error || !lead) return { ok: false, reason: "リードが見つかりません" };

  const current = lead.contact_form_url?.trim();
  if (current) return { ok: true, url: current, verified: true, alreadySet: true };

  const website = (websiteOverride ?? lead.website)?.trim();
  if (!website) return { ok: false, reason: "Webサイトが未入力です" };

  let found;
  try {
    found = await findContactFormUrl(website);
  } catch (err) {
    return { ok: false, reason: `探せませんでした：${err instanceof Error ? err.message : String(err)}` };
  }
  if (!found) return { ok: false, reason: "フォームが見つかりませんでした（サイトを開いて確認してください）" };

  const { error: updateError } = await supabase
    .from("leads")
    .update({ contact_form_url: found.url })
    .eq("id", leadId);
  if (updateError) return { ok: false, reason: updateError.message };

  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
  return { ok: true, url: found.url, verified: found.verified, alreadySet: false };
}
