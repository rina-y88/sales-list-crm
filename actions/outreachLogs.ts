"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { OutreachLog, OutreachChannel, LeadStatus } from "@/types/database";
import { OUTREACH_STATUS_BY_CHANNEL } from "@/types/database";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import { updateLead } from "@/actions/leads";
import { getOutreachBlockReasons } from "@/lib/outreach-guard";

export async function getOutreachLogs(leadId: string): Promise<OutreachLog[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("outreach_logs")
    .select("*")
    .eq("lead_id", leadId)
    .order("sent_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as OutreachLog[];
}

export async function createOutreachLog(
  leadId: string,
  formData: Partial<OutreachLog> & { channel: OutreachChannel },
  options: { updateStatus?: boolean } = { updateStatus: true }
) {
  const supabase = await createClient();

  // 送信ガード（特定電子メール法）：配信停止・営業お断り・取得元不明は記録させない
  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select("opted_out_at, ad_refusal, email_source, email")
    .eq("id", leadId)
    .single();
  if (leadError) throw new Error(leadError.message);
  const blockReasons = getOutreachBlockReasons(lead, formData.channel);
  if (blockReasons.length > 0) {
    throw new Error(`送信できません：${blockReasons.join(" / ")}`);
  }

  const { data, error } = await supabase
    .from("outreach_logs")
    .insert({
      ...formData,
      lead_id: leadId,
      staff_name: formData.staff_name?.trim() || DEFAULT_STAFF_NAME,
      sent_at: formData.sent_at ?? new Date().toISOString(),
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  if (options.updateStatus !== false) {
    try {
      const newStatus = OUTREACH_STATUS_BY_CHANNEL[formData.channel] as LeadStatus;
      await updateLead(leadId, { status: newStatus });
    } catch {
      // ステータス未登録など — 履歴保存は成功させる
    }
  }

  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
  return data as OutreachLog;
}

export async function updateOutreachLog(
  id: string,
  leadId: string,
  formData: Partial<OutreachLog>
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("outreach_logs")
    .update(formData)
    .eq("id", id);

  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
}

export async function deleteOutreachLog(id: string, leadId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("outreach_logs").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/leads/${leadId}`);
}
