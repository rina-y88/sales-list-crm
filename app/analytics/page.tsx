import { getRecentStats, getDistinctAnalyticsStaff } from "@/actions/analytics";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import { AnalyticsDashboard } from "@/components/analytics/AnalyticsDashboard";

interface Props {
  searchParams: Promise<{ staff?: string }>;
}

export default async function AnalyticsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const staff = sp.staff ?? DEFAULT_STAFF_NAME;
  const [stats, staffList] = await Promise.all([
    getRecentStats(staff),
    getDistinctAnalyticsStaff(),
  ]);

  return (
    <AnalyticsDashboard
      stats={stats}
      staffList={staffList}
      selectedStaff={staff}
    />
  );
}
