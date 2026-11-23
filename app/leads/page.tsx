import { getLeads, getDistinctIndustries, getDistinctStaff, getDistinctListNames } from "@/actions/leads";
import { getLeadStatusOptions } from "@/actions/leadStatusOptions";
import { LeadsClient } from "@/components/leads/LeadsClient";
import type { LeadsSearchParams } from "@/types/database";

// まとめてAI下書き（1件ずつサーバーアクションを呼ぶ）のため上限を延ばす
export const maxDuration = 60;

interface PageProps {
  searchParams: Promise<{
    company_name?: string;
    phone?: string;
    prefecture?: string;
    status?: string;
    industry?: string;
    list_name?: string;
    show_archived?: string;
    page?: string;
    sort_by?: string;
    sort_order?: string;
  }>;
}

export default async function LeadsPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const params: LeadsSearchParams = {
    company_name: sp.company_name,
    phone: sp.phone,
    prefecture: sp.prefecture,
    status: sp.status,
    industry: sp.industry,
    list_name: sp.list_name,
    show_archived: sp.show_archived === "1",
    page: sp.page ? parseInt(sp.page) : 1,
    sort_by: (sp.sort_by as keyof import("@/types/database").Lead) ?? "customer_no",
    sort_order: (sp.sort_order as "asc" | "desc") ?? "asc",
  };

  const [{ leads, total, page, per_page }, industries, staff, listNames, statusOptions] = await Promise.all([
    getLeads(params),
    getDistinctIndustries(),
    getDistinctStaff(),
    getDistinctListNames(),
    getLeadStatusOptions(),
  ]);

  return (
    <LeadsClient
      leads={leads}
      total={total}
      page={page}
      perPage={per_page}
      searchParams={sp}
      industries={industries}
      staff={staff}
      listNames={listNames}
      statusOptions={statusOptions}
    />
  );
}
