import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { fetchHtml, htmlToText } from "@/lib/site-text";
import { findAdRefusal, formatAdRefusalNote, type AdRefusalHit } from "@/lib/ad-refusal";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** 取得済みページの HTML から営業お断りを探す */
export function checkPageForAdRefusal(page: { url: string; html: string }): AdRefusalHit | null {
  const snippet = findAdRefusal(htmlToText(page.html));
  return snippet ? { snippet, url: page.url } : null;
}

/** ページを開いて営業お断りを探す（最初に見つかったもの） */
export async function scanPagesForAdRefusal(
  urls: (string | null | undefined)[],
  timeoutMs = 8_000
): Promise<AdRefusalHit | null> {
  const unique = [...new Set(urls.map((u) => u?.trim()).filter((u): u is string => !!u))];
  const pages = await Promise.all(unique.map((u) => fetchHtml(u, timeoutMs)));
  for (const page of pages) {
    const hit = page && checkPageForAdRefusal(page);
    if (hit) return hit;
  }
  return null;
}

/**
 * 営業お断りにチェックを入れ、根拠を残す。
 * すでにチェック済みのリードは触らない（手で書いたメモを上書きしない）。
 * 戻り値：残した根拠の文
 */
export async function saveAdRefusal(
  supabase: Supabase,
  leadId: string,
  hit: AdRefusalHit,
  via: string
): Promise<string> {
  const note = formatAdRefusalNote(hit, via);
  const { error } = await supabase
    .from("leads")
    .update({ ad_refusal: true, ad_refusal_note: note })
    .eq("id", leadId)
    .eq("ad_refusal", false);
  if (error) {
    // 019 未実行（根拠の列がない）ときはチェックだけ入れる
    const { error: e2 } = await supabase
      .from("leads")
      .update({ ad_refusal: true })
      .eq("id", leadId);
    if (e2) throw new Error(e2.message);
  }
  return note;
}
