export interface DailyStat {
  id: string;
  date: string;
  staff_name: string;
  calls: number;
  conversations: number;
  hits: number;
  closings: number;
  appointments: number;
  adoptions: number;
  completed_lists: number | null;
}

export interface AggregatedStats {
  calls: number;
  conversations: number;
  hits: number;
  closings: number;
  appointments: number;
  adoptions: number;
  completed_lists: number | null;
  working_days: number;
}

export interface ComputedStats extends AggregatedStats {
  conversation_rate: string;
  hit_rate: string;
  closing_rate: string;
  appointment_rate: string;
  adoption_rate: string;
  completed_appointment_rate: string | null;
  avg_calls_per_day: string;
  avg_appointments_per_day: string;
  avg_calls_per_term: string;
}

function pct(numerator: number, denominator: number): string {
  if (denominator === 0) return "—";
  return (numerator / denominator * 100).toFixed(1) + "%";
}

function avg(value: number, days: number): string {
  if (days === 0) return "—";
  return (value / days).toFixed(1);
}

export function computeStats(agg: AggregatedStats): ComputedStats {
  // 1ターム = 5稼働日（週ベース）
  const terms = Math.max(1, Math.ceil(agg.working_days / 5));

  return {
    ...agg,
    conversation_rate: pct(agg.conversations, agg.calls),
    hit_rate: pct(agg.hits, agg.conversations),
    closing_rate: pct(agg.closings, agg.hits),
    appointment_rate: pct(agg.appointments, agg.closings),
    adoption_rate: pct(agg.adoptions, agg.appointments),
    completed_appointment_rate:
      agg.completed_lists != null && agg.completed_lists > 0
        ? pct(agg.appointments, agg.completed_lists)
        : null,
    avg_calls_per_day: avg(agg.calls, agg.working_days),
    avg_appointments_per_day: avg(agg.appointments, agg.working_days),
    avg_calls_per_term: avg(agg.calls, terms),
  };
}

export function aggregate(rows: DailyStat[]): AggregatedStats {
  const totals = rows.reduce(
    (acc, r) => ({
      calls: acc.calls + r.calls,
      conversations: acc.conversations + r.conversations,
      hits: acc.hits + r.hits,
      closings: acc.closings + r.closings,
      appointments: acc.appointments + r.appointments,
      adoptions: acc.adoptions + r.adoptions,
      completed_lists:
        r.completed_lists != null
          ? (acc.completed_lists ?? 0) + r.completed_lists
          : acc.completed_lists,
    }),
    {
      calls: 0, conversations: 0, hits: 0,
      closings: 0, appointments: 0, adoptions: 0,
      completed_lists: null as number | null,
    }
  );

  const working_days = new Set(rows.map((r) => r.date)).size;

  return { ...totals, working_days };
}
