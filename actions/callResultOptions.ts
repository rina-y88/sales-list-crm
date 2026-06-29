"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface CallResultOption {
  id: string;
  label: string;
  sort_order: number;
}

// SQL migration 未実行でもページが壊れないようにフォールバックを持つ
const FALLBACK_OPTIONS: CallResultOption[] = [
  "折TELあり","アポOK","訪問済","受注","失注",
  "NG","不在","担当不在","留守電","番号不明","その他",
].map((label, i) => ({ id: label, label, sort_order: i + 1 }));

export async function getCallResultOptions(): Promise<CallResultOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("call_result_options")
    .select("id, label, sort_order")
    .order("sort_order", { ascending: true });
  if (error) return FALLBACK_OPTIONS; // テーブル未作成時は固定値で返す
  return data?.length ? data : FALLBACK_OPTIONS;
}

export async function createCallResultOption(label: string) {
  const supabase = await createClient();
  const { data: max } = await supabase
    .from("call_result_options")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .single();
  const nextOrder = (max?.sort_order ?? 0) + 1;
  const { error } = await supabase
    .from("call_result_options")
    .insert({ label: label.trim(), sort_order: nextOrder });
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

export async function updateCallResultOption(id: string, label: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("call_result_options")
    .update({ label: label.trim() })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

export async function deleteCallResultOption(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("call_result_options")
    .delete()
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

export async function reorderCallResultOptions(ids: string[]) {
  const supabase = await createClient();
  await Promise.all(
    ids.map((id, i) =>
      supabase.from("call_result_options").update({ sort_order: i + 1 }).eq("id", id)
    )
  );
  revalidatePath("/leads");
}
