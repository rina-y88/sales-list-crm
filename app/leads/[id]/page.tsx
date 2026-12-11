import { getLead, getAdjacentLeadIds, getDistinctStaff, getDistinctIndustries, getDistinctListNames } from "@/actions/leads";
import { getLeadStatusOptions } from "@/actions/leadStatusOptions";
import { getCallResultOptions } from "@/actions/callResultOptions";
import { getNegotiationLogs } from "@/actions/negotiation";
import { getContractLogs } from "@/actions/contract";
import { getOutreachTemplates } from "@/actions/outreachTemplates";
import { getDraftsForLead, getSentDraftIds } from "@/actions/outreachDrafts";
import { LeadDetailClient } from "@/components/leads/LeadDetailClient";
import { notFound } from "next/navigation";
import type { LeadsSearchParams } from "@/types/database";

// AI下書き（サイト取得10秒＋生成）のため、サーバーアクションの上限を延ばす
export const maxDuration = 60;

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function LeadDetailPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;

  const listParams: LeadsSearchParams = {
    company_name: sp.company_name,
    phone: sp.phone,
    prefecture: sp.prefecture,
    status: sp.status,
    industry: sp.industry,
    list_name: sp.list_name,
    sort_by: sp.sort_by as keyof import("@/types/database").Lead | undefined,
    sort_order: sp.sort_order as "asc" | "desc" | undefined,
  };

  // callResultOptions は notFound の外で取得（テーブル未作成でも 404 にしない）
  const [callResultOptions, statusOptions, outreachTemplates] = await Promise.all([
    getCallResultOptions(),
    getLeadStatusOptions(),
    getOutreachTemplates().catch(() => undefined),
  ]);

  try {
    const [data, adjacent, staff, industries, listNames, negotiationLogs, contractLogs, drafts, sentDraftIds] = await Promise.all([
      getLead(id),
      getAdjacentLeadIds(id, listParams),
      getDistinctStaff(),
      getDistinctIndustries(),
      getDistinctListNames(),
      getNegotiationLogs(id).catch(() => []),
      getContractLogs(id).catch(() => []),
      getDraftsForLead(id).catch(() => []),
      getSentDraftIds(id).catch(() => []),
    ]);
    return (
      <LeadDetailClient
        lead={data}
        adjacent={adjacent}
        searchQuery={new URLSearchParams(
          Object.fromEntries(Object.entries(sp).filter(([, v]) => v !== undefined)) as Record<string, string>
        ).toString()}
        staff={staff}
        industries={industries}
        listNames={listNames}
        callResultOptions={callResultOptions}
        statusOptions={statusOptions}
        negotiationLogs={negotiationLogs}
        contractLogs={contractLogs}
        drafts={drafts}
        sentDraftIds={sentDraftIds}
        outreachTemplates={outreachTemplates}
      />
    );
  } catch {
    notFound();
  }
}
