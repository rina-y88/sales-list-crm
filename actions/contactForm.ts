"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { findContactFormUrl } from "@/lib/contact-form-finder";
import {
  checkPageForAdRefusal,
  saveAdRefusal,
  scanPagesForAdRefusal,
} from "@/lib/ad-refusal-server";
import type { AdRefusalHit } from "@/lib/ad-refusal";

/** adRefusalNote：今回「営業お断り」を自動でチェックしたときの根拠 */
export type FindFormResult =
  | { ok: true; url: string; verified: boolean; alreadySet: boolean; adRefusalNote?: string }
  | { ok: false; reason: string; adRefusalNote?: string };

/**
 * リードのWebサイトから問い合わせフォームURLを探して保存する。
 * すでにフォームURLが入っているリードは上書きしない。
 * あわせて、開いたページに「営業お断り」の記載があれば自動でチェックを入れる。
 * websiteOverride：詳細画面で未保存のWebサイト欄の値を使うとき
 */
export async function findContactFormForLead(
  leadId: string,
  websiteOverride?: string | null
): Promise<FindFormResult> {
  const supabase = await createClient();
  const { data: lead, error } = await supabase
    .from("leads")
    .select("id, website, contact_form_url, ad_refusal")
    .eq("id", leadId)
    .single();
  if (error || !lead) return { ok: false, reason: "リードが見つかりません" };

  const website = (websiteOverride ?? lead.website)?.trim();
  const current = lead.contact_form_url?.trim();

  async function markRefusal(hit: AdRefusalHit | null): Promise<string | undefined> {
    if (!hit || lead!.ad_refusal) return undefined;
    try {
      return await saveAdRefusal(supabase, leadId, hit, "サイト確認");
    } catch {
      return undefined;
    }
  }

  function revalidate() {
    revalidatePath(`/leads/${leadId}`);
    revalidatePath("/leads");
  }

  // フォームURL登録済み：トップとフォームのページだけ営業お断りを確認する
  if (current) {
    const adRefusalNote = lead.ad_refusal
      ? undefined
      : await markRefusal(await scanPagesForAdRefusal([website, current]));
    if (adRefusalNote) revalidate();
    return { ok: true, url: current, verified: true, alreadySet: true, adRefusalNote };
  }

  if (!website) return { ok: false, reason: "Webサイトが未入力です" };

  let refusal: AdRefusalHit | null = null;
  let found;
  try {
    found = await findContactFormUrl(website, undefined, (page) => {
      refusal ??= checkPageForAdRefusal(page);
    });
  } catch (err) {
    return { ok: false, reason: `探せませんでした：${err instanceof Error ? err.message : String(err)}` };
  }
  // 確かめられなかった候補（JavaScript で描かれるフォーム）は開いていないので、ここで確認する
  if (!refusal && found && !found.verified) {
    refusal = await scanPagesForAdRefusal([found.url]);
  }
  const adRefusalNote = await markRefusal(refusal);

  if (!found) {
    if (adRefusalNote) revalidate();
    return {
      ok: false,
      reason: "フォームが見つかりませんでした（サイトを開いて確認してください）",
      adRefusalNote,
    };
  }

  const { error: updateError } = await supabase
    .from("leads")
    .update({ contact_form_url: found.url })
    .eq("id", leadId);
  if (updateError) return { ok: false, reason: updateError.message, adRefusalNote };

  revalidate();
  return { ok: true, url: found.url, verified: found.verified, alreadySet: false, adRefusalNote };
}
