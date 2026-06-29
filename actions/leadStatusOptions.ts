"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface LeadStatusOption {
  id: string;
  label: string;
  sort_order: number;
}

const FALLBACK: LeadStatusOption[] = [
  "未対応","アプローチ中","保留","商談中","成約","失注","代表NG","対象外",
].map((label, i) => ({ id: label, label, sort_order: i + 1 }));

export async function getLeadStatusOptions(): Promise<LeadStatusOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lead_status_options")
    .select("id, label, sort_order")
    .order("sort_order", { ascending: true });
  if (error) return FALLBACK;
  return data?.length ? data : FALLBACK;
}

export async function createLeadStatusOption(label: string) {
  const supabase = await createClient();
  const { data: max } = await supabase
    .from("lead_status_options")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .single();
  const { error } = await supabase
    .from("lead_status_options")
    .insert({ label: label.trim(), sort_order: (max?.sort_order ?? 0) + 1 });
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

export async function updateLeadStatusOption(id: string, label: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("lead_status_options")
    .update({ label: label.trim() })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

export async function deleteLeadStatusOption(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("lead_status_options")
    .delete()
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

export async function reorderLeadStatusOptions(ids: string[]) {
  const supabase = await createClient();
  await Promise.all(
    ids.map((id, i) =>
      supabase.from("lead_status_options").update({ sort_order: i + 1 }).eq("id", id)
    )
  );
  revalidatePath("/leads");
}
