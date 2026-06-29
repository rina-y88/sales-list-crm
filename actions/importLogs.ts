"use server";

import { createClient } from "@/lib/supabase/server";
import type { ImportLog } from "@/types/database";

export async function getImportLogs(limit = 50): Promise<ImportLog[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("import_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    // テーブル未作成時は空配列
    if (error.message.includes("import_logs")) return [];
    throw new Error(error.message);
  }
  return (data ?? []) as ImportLog[];
}
