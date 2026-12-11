"use server";

import { createClient } from "@/lib/supabase/server";
import {
  BUILTIN_TEMPLATE_ID,
  builtinTemplate,
  type OutreachTemplate,
  type TemplateChannel,
} from "@/lib/outreach-templates";

const COLUMNS = "id, channel, name, subject, body, sort_order";

export interface ChannelTemplates {
  templates: OutreachTemplate[];
  /** 前回選んだテンプレート（なければ先頭） */
  defaultId: string;
}

export type OutreachTemplatesResult = Record<TemplateChannel, ChannelTemplates>;

const CHANNELS: TemplateChannel[] = ["form", "email"];

export async function getOutreachTemplates(): Promise<OutreachTemplatesResult> {
  const supabase = await createClient();
  const [{ data, error }, { data: { user } }] = await Promise.all([
    supabase
      .from("outreach_templates")
      .select(COLUMNS)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.auth.getUser(),
  ]);

  let prefs: { channel: string; template_id: string | null }[] = [];
  if (user && !error) {
    const { data: p } = await supabase
      .from("user_outreach_template")
      .select("channel, template_id")
      .eq("user_id", user.id);
    prefs = p ?? [];
  }

  const rows = (error ? [] : data ?? []) as OutreachTemplate[];
  const result = {} as OutreachTemplatesResult;
  for (const channel of CHANNELS) {
    const list = rows.filter((t) => t.channel === channel);
    const templates = list.length ? list : [builtinTemplate(channel)];
    const prefId = prefs.find((p) => p.channel === channel)?.template_id;
    result[channel] = {
      templates,
      defaultId:
        prefId && templates.some((t) => t.id === prefId) ? prefId : templates[0].id,
    };
  }
  return result;
}

/** 選んだテンプレートを次回のデフォルトにする */
export async function setDefaultOutreachTemplate(channel: TemplateChannel, templateId: string) {
  if (templateId === BUILTIN_TEMPLATE_ID) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("ログインしてください");
  const { error } = await supabase.from("user_outreach_template").upsert({
    user_id: user.id,
    channel,
    template_id: templateId,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

interface TemplateInput {
  name: string;
  subject: string | null;
  body: string;
}

function clean(channel: TemplateChannel, input: TemplateInput) {
  if (!input.name.trim()) throw new Error("テンプレート名を入力してください");
  if (!input.body.trim()) throw new Error("本文を入力してください");
  if (channel === "email" && !input.subject?.trim()) throw new Error("件名を入力してください");
  return {
    name: input.name.trim(),
    subject: channel === "email" ? input.subject!.trim() : null,
    body: input.body,
  };
}

export async function createOutreachTemplate(
  channel: TemplateChannel,
  input: TemplateInput
): Promise<OutreachTemplate> {
  const values = clean(channel, input);
  const supabase = await createClient();
  const { data: max } = await supabase
    .from("outreach_templates")
    .select("sort_order")
    .eq("channel", channel)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("outreach_templates")
    .insert({ channel, ...values, sort_order: (max?.sort_order ?? 0) + 1 })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data as OutreachTemplate;
}

export async function updateOutreachTemplate(
  id: string,
  channel: TemplateChannel,
  input: TemplateInput
) {
  const values = clean(channel, input);
  const supabase = await createClient();
  const { error } = await supabase.from("outreach_templates").update(values).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteOutreachTemplate(id: string, channel: TemplateChannel) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("outreach_templates")
    .select("id", { count: "exact", head: true })
    .eq("channel", channel);
  if ((count ?? 0) <= 1) throw new Error("テンプレートは1件以上必要です");
  const { error } = await supabase.from("outreach_templates").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
