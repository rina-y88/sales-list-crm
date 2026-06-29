"use client";

import type { ComputedStats } from "@/types/analytics";

interface Props {
  computed: ComputedStats;
  period: string;
}

interface MetricCardProps {
  label: string;
  value: number | string;
  sub?: string;
  highlight?: boolean;
}

function MetricCard({ label, value, sub, highlight }: MetricCardProps) {
  return (
    <div className={`rounded-lg p-4 space-y-1 ${highlight ? "bg-blue-50 border border-blue-200" : "bg-white border"}`}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-2xl font-bold ${highlight ? "text-blue-700" : "text-slate-800"}`}>
        {value}
      </p>
      {sub && <p className="text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

interface RateCardProps {
  label: string;
  value: string;
  formula: string;
  important?: boolean;
}

function RateCard({ label, value, formula, important }: RateCardProps) {
  return (
    <div className={`rounded-lg p-3 space-y-1 ${important ? "bg-orange-50 border border-orange-200" : "bg-slate-50 border"}`}>
      <p className={`text-xs font-medium ${important ? "text-orange-700" : "text-slate-500"}`}>
        {label}
      </p>
      <p className={`text-xl font-bold ${important ? "text-orange-600" : "text-slate-700"}`}>
        {value}
      </p>
      <p className="text-[10px] text-slate-400">{formula}</p>
    </div>
  );
}

export function StatsPanel({ computed, period }: Props) {
  const {
    calls, conversations, hits, closings, appointments, adoptions,
    completed_lists, working_days,
    conversation_rate, hit_rate, closing_rate, appointment_rate,
    adoption_rate, completed_appointment_rate,
    avg_calls_per_day, avg_appointments_per_day, avg_calls_per_term,
  } = computed;

  return (
    <div className="space-y-4">
      {/* 累計数値 */}
      <div>
        <h2 className="text-sm font-medium text-slate-500 mb-3">{period}の累計数値</h2>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          <MetricCard label="コール数" value={calls.toLocaleString()} />
          <MetricCard label="対話数" value={conversations.toLocaleString()} />
          <MetricCard label="HIT数" value={hits.toLocaleString()} />
          <MetricCard label="CL数" value={closings.toLocaleString()} />
          <MetricCard label="アポ数" value={appointments.toLocaleString()} highlight />
          <MetricCard label="採用数" value={adoptions.toLocaleString()} />
        </div>
        {completed_lists != null && (
          <p className="text-xs text-slate-400 mt-2">完了リスト数: {completed_lists.toLocaleString()} 件</p>
        )}
      </div>

      {/* 率 */}
      <div>
        <h2 className="text-sm font-medium text-slate-500 mb-3">各種率</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <RateCard label="対話率（通電率）" value={conversation_rate} formula="対話 ÷ コール" />
          <RateCard label="HIT率" value={hit_rate} formula="HIT ÷ 対話" />
          <RateCard label="CL率" value={closing_rate} formula="CL ÷ HIT" />
          <RateCard label="アポ率" value={appointment_rate} formula="アポ ÷ CL" important />
          <RateCard label="採用率" value={adoption_rate} formula="採用 ÷ アポ" />
          {completed_appointment_rate != null && (
            <RateCard
              label="対完了アポ率"
              value={completed_appointment_rate}
              formula="アポ ÷ 完了リスト"
              important
            />
          )}
        </div>
      </div>

      {/* 平均値 */}
      <div>
        <h2 className="text-sm font-medium text-slate-500 mb-3">
          平均値
          <span className="ml-2 text-slate-400 font-normal">（稼働 {working_days} 日）</span>
        </h2>
        <div className="grid grid-cols-3 gap-3">
          <MetricCard
            label="1日平均コール数"
            value={avg_calls_per_day}
            sub="コール ÷ 稼働日数"
          />
          <MetricCard
            label="1日平均アポ数"
            value={avg_appointments_per_day}
            sub="アポ ÷ 稼働日数"
          />
          <MetricCard
            label="1ターム平均コール"
            value={avg_calls_per_term}
            sub="コール ÷ ターム数（5日/ターム）"
          />
        </div>
      </div>
    </div>
  );
}
