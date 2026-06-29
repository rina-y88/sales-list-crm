"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { DailyStat } from "@/types/analytics";
import { subDays, format } from "date-fns";
import {
  aggregateCallLogsToDaily,
  mergeDailyStats,
  ensureStaffInList,
  normalizeStaff,
} from "@/lib/call-analytics";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";

export async function upsertDailyStat(data: Omit<DailyStat, "id">) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("call_daily_stats")
    .upsert(data, { onConflict: "date,staff_name" });
  if (error) throw new Error(error.message);
  revalidatePath("/analytics");
}

export async function deleteDailyStat(id: string) {
  if (id.startsWith("auto-")) {
    throw new Error("通話履歴から自動集計された行はここから削除できません");
  }
  const supabase = await createClient();
  const { error } = await supabase.from("call_daily_stats").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/analytics");
}

async function fetchManualStats(from: string, staffFilter?: string): Promise<DailyStat[]> {
  const supabase = await createClient();
  let query = supabase
    .from("call_daily_stats")
    .select("*")
    .gte("date", from)
    .order("date", { ascending: false });

  if (staffFilter === DEFAULT_STAFF_NAME) {
    query = query.in("staff_name", [DEFAULT_STAFF_NAME, "山田璃菜"]);
  } else if (staffFilter) {
    query = query.eq("staff_name", staffFilter);
  }

  const { data, error } = await query;
  if (error) {
    if (error.message.includes("call_daily_stats")) return [];
    throw new Error(error.message);
  }
  return ((data ?? []) as DailyStat[]).map((r) => ({
    ...r,
    staff_name: normalizeStaff(r.staff_name),
  }));
}

async function fetchCallLogsForAnalytics(from: string, staffFilter?: string) {
  const supabase = await createClient();
  let query = supabase
    .from("call_logs")
    .select("occurred_at, staff_name, result, rep_hit")
    .gte("occurred_at", `${from}T00:00:00+09:00`);

  if (staffFilter === DEFAULT_STAFF_NAME) {
    query = query.in("staff_name", [DEFAULT_STAFF_NAME, "山田璃菜"]);
  } else if (staffFilter) {
    query = query.eq("staff_name", staffFilter);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function buildStats(from: string, staffFilter?: string): Promise<DailyStat[]> {
  const [manual, logs] = await Promise.all([
    fetchManualStats(from, staffFilter),
    fetchCallLogsForAnalytics(from, staffFilter),
  ]);
  const auto = aggregateCallLogsToDaily(logs);
  return mergeDailyStats(auto, manual);
}

export async function getAllStats(staffFilter?: string): Promise<DailyStat[]> {
  const from = format(new Date(new Date().getFullYear(), 0, 1), "yyyy-MM-dd");
  return buildStats(from, staffFilter);
}

export async function getRecentStats(staffFilter?: string): Promise<DailyStat[]> {
  const from = format(subDays(new Date(), 365), "yyyy-MM-dd");
  return buildStats(from, staffFilter);
}

export async function getDistinctAnalyticsStaff(): Promise<string[]> {
  const supabase = await createClient();
  const [manualRes, logsRes] = await Promise.all([
    supabase.from("call_daily_stats").select("staff_name"),
    supabase.from("call_logs").select("staff_name"),
  ]);

  const names = [
    ...(manualRes.data ?? []).map((r) => r.staff_name as string),
    ...(logsRes.data ?? []).map((r) => r.staff_name as string),
  ];
  return ensureStaffInList(names);
}
