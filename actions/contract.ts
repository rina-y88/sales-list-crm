"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ContractLog } from "@/types/database";

export async function getContractLogs(leadId: string): Promise<ContractLog[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contract_logs")
    .select("*")
    .eq("lead_id", leadId)
    .order("occurred_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createContractLog(
  leadId: string,
  form: Partial<ContractLog>
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contract_logs")
    .insert({ ...form, lead_id: leadId })
    .select()
    .single();
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
  return data as ContractLog;
}

export async function updateContractLog(
  id: string,
  leadId: string,
  form: Partial<ContractLog>
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("contract_logs")
    .update(form)
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
}

export async function deleteContractLog(id: string, leadId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("contract_logs")
    .delete()
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
}
