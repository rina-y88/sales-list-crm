"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { saveAdRefusal } from "@/lib/ad-refusal-server";

/**
 * Chrome拡張がフォームのページで「営業お断り」を見つけたとき。
 * 戻り値：残した根拠（すでにチェック済みなら null）
 */
export async function markAdRefusalFromExtension(
  leadId: string,
  snippet: string,
  url: string
): Promise<string | null> {
  const supabase = await createClient();
  const { data: lead } = await supabase
    .from("leads")
    .select("ad_refusal")
    .eq("id", leadId)
    .single();
  if (!lead || lead.ad_refusal) return null;
  const note = await saveAdRefusal(
    supabase,
    leadId,
    { snippet: snippet.slice(0, 200), url: url.slice(0, 500) },
    "フォーム自動入力"
  );
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
  return note;
}

/** 拡張で「読み違いなので入力する」を押したとき：自動で入れたチェックを外す */
export async function clearAdRefusalFromExtension(leadId: string, note: string) {
  const supabase = await createClient();
  // 自動で入れた根拠のままのときだけ外す（その後に人が書き換えていたら触らない）
  const { error } = await supabase
    .from("leads")
    .update({ ad_refusal: false, ad_refusal_note: null })
    .eq("id", leadId)
    .eq("ad_refusal_note", note);
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
}
