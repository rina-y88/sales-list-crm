"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { NegotiationLog } from "@/types/database";

export async function getNegotiationLogs(leadId: string): Promise<NegotiationLog[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("negotiation_logs")
    .select("*")
    .eq("lead_id", leadId)
    .order("occurred_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createNegotiationLog(
  leadId: string,
  form: Partial<NegotiationLog>
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("negotiation_logs")
    .insert({ ...form, lead_id: leadId })
    .select()
    .single();
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
  return data as NegotiationLog;
}

export async function updateNegotiationLog(
  id: string,
  leadId: string,
  form: Partial<NegotiationLog>
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("negotiation_logs")
    .update(form)
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
}

export async function deleteNegotiationLog(id: string, leadId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("negotiation_logs")
    .delete()
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
}
