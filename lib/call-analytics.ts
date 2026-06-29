import type { CallLog } from "@/types/database";
import type { DailyStat } from "@/types/analytics";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";

function normalizeStaff(name: string | null | undefined): string {
  const s = name?.trim() || DEFAULT_STAFF_NAME;
  if (s === "山田璃菜") return DEFAULT_STAFF_NAME;
  return s;
}

export { normalizeStaff };
const NO_CONVERSATION = new Set(["不在", "留守電", "番号不明", "担当不在"]);
const HIT_RESULTS = new Set(["折TELあり", "アポOK", "訪問済", "受注", "商談中"]);
const CLOSING_RESULTS = new Set(["アポOK", "訪問済", "受注"]);
const APPOINTMENT_RESULTS = new Set(["アポOK", "訪問済"]);
const ADOPTION_RESULTS = new Set(["受注"]);

function localDate(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(d);
}

function classify(result: string | null | undefined, repHit?: boolean) {
  const r = result ?? "";
  return {
    conversation: r !== "" && !NO_CONVERSATION.has(r),
    hit: repHit === true || HIT_RESULTS.has(r),
    closing: CLOSING_RESULTS.has(r),
    appointment: APPOINTMENT_RESULTS.has(r),
    adoption: ADOPTION_RESULTS.has(r),
  };
}

export function aggregateCallLogsToDaily(
  logs: Pick<CallLog, "occurred_at" | "staff_name" | "result" | "rep_hit">[]
): DailyStat[] {
  const map = new Map<string, DailyStat>();

  for (const log of logs) {
    if (!log.occurred_at) continue;
    const staff = normalizeStaff(log.staff_name);
    const date = localDate(log.occurred_at);
    const key = `${date}|${staff}`;
    const c = classify(log.result, log.rep_hit);

    const row =
      map.get(key) ??
      ({
        id: `auto-${date}-${staff}`,
        date,
        staff_name: staff,
        calls: 0,
        conversations: 0,
        hits: 0,
        closings: 0,
        appointments: 0,
        adoptions: 0,
        completed_lists: null,
      } satisfies DailyStat);

    row.calls += 1;
    if (c.conversation) row.conversations += 1;
    if (c.hit) row.hits += 1;
    if (c.closing) row.closings += 1;
    if (c.appointment) row.appointments += 1;
    if (c.adoption) row.adoptions += 1;

    map.set(key, row);
  }

  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** 通話履歴ベース + 手入力（完了リスト数など）を統合 */
export function mergeDailyStats(auto: DailyStat[], manual: DailyStat[]): DailyStat[] {
  const map = new Map<string, DailyStat>();
  const key = (r: DailyStat) => `${r.date}|${r.staff_name}`;

  for (const a of auto) map.set(key(a), a);

  for (const m of manual) {
    const k = key(m);
    const existing = map.get(k);
    if (existing) {
      const useManualMetrics = m.calls > 0;
      map.set(k, {
        id: m.id,
        date: m.date,
        staff_name: m.staff_name,
        calls: useManualMetrics ? m.calls : existing.calls,
        conversations: useManualMetrics ? m.conversations : existing.conversations,
        hits: useManualMetrics ? m.hits : existing.hits,
        closings: useManualMetrics ? m.closings : existing.closings,
        appointments: useManualMetrics ? m.appointments : existing.appointments,
        adoptions: useManualMetrics ? m.adoptions : existing.adoptions,
        completed_lists: m.completed_lists ?? existing.completed_lists,
      });
    } else {
      map.set(k, m);
    }
  }

  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function ensureStaffInList(list: string[]): string[] {
  const unique = [...new Set(list.filter(Boolean))];
  if (!unique.includes(DEFAULT_STAFF_NAME)) unique.unshift(DEFAULT_STAFF_NAME);
  else unique.sort((a) => (a === DEFAULT_STAFF_NAME ? -1 : 0));
  return unique;
}
