"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function deduplicateLeads(): Promise<{
  deleted: number;
  movedCallLogs: number;
}> {
  const supabase = await createClient();

  // ── 電話番号グループを取得 ──────────────────────────────────────
  const { data: allLeads, error } = await supabase
    .from("leads")
    .select("id, customer_no, company_name, phone")
    .order("customer_no", { ascending: true, nullsFirst: false });

  if (error) throw new Error(error.message);

  const leads = allLeads ?? [];

  // 残すべき id → 削除すべき id[] のマップを作成
  const toDelete: string[] = [];   // 削除対象
  const moveMap: Map<string, string> = new Map(); // 旧 lead_id → 新 keep_id

  // 電話番号でグループ化
  const byPhone = new Map<string, typeof leads>();
  for (const lead of leads) {
    const p = (lead.phone ?? "").replace(/[\s\-ー－]/g, "").trim();
    if (!p) continue;
    if (!byPhone.has(p)) byPhone.set(p, []);
    byPhone.get(p)!.push(lead);
  }

  for (const group of byPhone.values()) {
    if (group.length <= 1) continue;
    const [keep, ...dups] = group; // customer_no 昇順で先頭が最古
    for (const dup of dups) {
      if (!toDelete.includes(dup.id)) {
        toDelete.push(dup.id);
        moveMap.set(dup.id, keep.id);
      }
    }
  }

  if (toDelete.length === 0) {
    return { deleted: 0, movedCallLogs: 0 };
  }

  // ── 通話履歴を移動 ──────────────────────────────────────────────
  let movedCallLogs = 0;
  for (const [oldId, newId] of moveMap) {
    const { data: moved } = await supabase
      .from("call_logs")
      .update({ lead_id: newId })
      .eq("lead_id", oldId)
      .select("id");
    movedCallLogs += moved?.length ?? 0;
  }

  // ── 重複リードを削除 ──────────────────────────────────────────
  const { error: delError } = await supabase
    .from("leads")
    .delete()
    .in("id", toDelete);

  if (delError) throw new Error(delError.message);

  revalidatePath("/leads");
  return { deleted: toDelete.length, movedCallLogs };
}
