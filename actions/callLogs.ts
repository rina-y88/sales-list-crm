"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { CallLog } from "@/types/database";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";

export async function createCallLog(
  leadId: string,
  formData: Partial<CallLog>
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("call_logs")
    .insert({
      ...formData,
      lead_id: leadId,
      staff_name: formData.staff_name?.trim() || DEFAULT_STAFF_NAME,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/analytics");
  return data as CallLog;
}

export async function updateCallLog(
  id: string,
  leadId: string,
  formData: Partial<CallLog>
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("call_logs")
    .update(formData)
    .eq("id", id);

  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/analytics");
}

export async function deleteCallLog(id: string, leadId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("call_logs").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/analytics");
}
