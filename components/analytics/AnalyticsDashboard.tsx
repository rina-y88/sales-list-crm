"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  startOfWeek, startOfMonth, startOfYear,
  subDays, isAfter, isEqual, parseISO, format,
} from "date-fns";
import { ja } from "date-fns/locale";
import type { DailyStat } from "@/types/analytics";
import { aggregate, computeStats } from "@/types/analytics";
import { DailyInputForm } from "./DailyInputForm";
import { StatsPanel } from "./StatsPanel";
import { DailyTable } from "./DailyTable";
import { Button } from "@/components/ui/button";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface Props {
  stats: DailyStat[];
  staffList: string[];
  selectedStaff?: string;
}

type Period = "today" | "week" | "30days" | "month" | "year";

const PERIOD_LABELS: Record<Period, string> = {
  today:  "今日",
  week:   "今週",
  "30days": "直近30日",
  month:  "今月",
  year:   "今年",
};

function filterByPeriod(rows: DailyStat[], period: Period): DailyStat[] {
  const now = new Date();
  const today = format(now, "yyyy-MM-dd");

  let from: string;
  switch (period) {
    case "today":
      from = today;
      break;
    case "week":
      from = format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd");
      break;
    case "30days":
      from = format(subDays(now, 29), "yyyy-MM-dd");
      break;
    case "month":
      from = format(startOfMonth(now), "yyyy-MM-dd");
      break;
    case "year":
      from = format(startOfYear(now), "yyyy-MM-dd");
      break;
  }

  return rows.filter((r) => r.date >= from && r.date <= today);
}

export function AnalyticsDashboard({ stats, staffList, selectedStaff }: Props) {
  const router = useRouter();
  const [activePeriod, setActivePeriod] = useState<Period>("today");
  const [localStats, setLocalStats] = useState<DailyStat[]>(stats);
  const [showInput, setShowInput] = useState(false);

  useEffect(() => {
    setLocalStats(stats);
  }, [stats]);

  const filtered = useMemo(
    () => filterByPeriod(localStats, activePeriod),
    [localStats, activePeriod]
  );

  const computed = useMemo(() => computeStats(aggregate(filtered)), [filtered]);

  function handleStaffChange(v: string | null) {
    const params = new URLSearchParams();
    if (v && v !== DEFAULT_STAFF_NAME) params.set("staff", v);
    router.push(`/analytics?${params.toString()}`);
  }

  function handleSaved(newStat: DailyStat) {
    setLocalStats((prev) => {
      const exists = prev.find(
        (s) => s.date === newStat.date && s.staff_name === newStat.staff_name
      );
      if (exists) {
        return prev.map((s) =>
          s.date === newStat.date && s.staff_name === newStat.staff_name ? newStat : s
        );
      }
      return [newStat, ...prev].sort((a, b) => b.date.localeCompare(a.date));
    });
    setShowInput(false);
  }

  function handleDeleted(id: string) {
    setLocalStats((prev) => prev.filter((s) => s.id !== id));
  }

  return (
    <div className="space-y-6">
      {/* ヘッダー */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-semibold">テレアポ分析</h1>
        <div className="flex items-center gap-3">
          {/* 担当者フィルター */}
          <Select
            value={selectedStaff ?? DEFAULT_STAFF_NAME}
            onValueChange={handleStaffChange}
          >
            <SelectTrigger className="w-36 h-8">
              <SelectValue placeholder={DEFAULT_STAFF_NAME} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_STAFF_NAME}>{DEFAULT_STAFF_NAME}</SelectItem>
              {staffList.filter((s) => s !== DEFAULT_STAFF_NAME).map((s) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={() => setShowInput((v) => !v)}>
            {showInput ? "閉じる" : "+ 日次データ入力"}
          </Button>
        </div>
      </div>

      {/* 日次データ入力フォーム */}
      {showInput && (
        <DailyInputForm
          staffList={staffList}
          onSaved={handleSaved}
        />
      )}

      {/* 期間タブ */}
      <p className="text-xs text-slate-400">
        コール数などはリード詳細の「通話履歴」から自動集計されます。完了リスト数のみ「日次データ入力」で追加できます。
      </p>
      <div className="flex gap-2 flex-wrap">
        {(Object.entries(PERIOD_LABELS) as [Period, string][]).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActivePeriod(key)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
              activePeriod === key
                ? "bg-blue-600 text-white"
                : "bg-white border text-slate-600 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 集計パネル */}
      <StatsPanel computed={computed} period={PERIOD_LABELS[activePeriod]} />

      {/* 日次データ一覧 */}
      <DailyTable
        rows={filterByPeriod(localStats, activePeriod)}
        onDeleted={handleDeleted}
        onEdit={(stat) => {
          // 編集は入力フォームを開く（将来拡張）
          setShowInput(true);
        }}
      />
    </div>
  );
}
