"use client";

import { useState } from "react";
import type { PendingDraft } from "@/actions/outreachDrafts";
import { DraftCard } from "./DraftCard";

export function DraftsClient({
  initialDrafts,
  loadError,
}: {
  initialDrafts: PendingDraft[];
  loadError: string | null;
}) {
  const [drafts, setDrafts] = useState<PendingDraft[]>(initialDrafts);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline gap-3">
        <h1 className="text-xl font-semibold">AI下書き</h1>
        <span className="text-sm text-slate-500">未処理 {drafts.length} 件（新しい順）</span>
      </div>
      <p className="text-sm text-slate-500">
        承認した下書きは、各リードの詳細画面からコピーして送り、「送信済みにする」で記録してください。
      </p>

      {loadError && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-3">
          {loadError}
        </p>
      )}

      {drafts.length === 0 && !loadError ? (
        <div className="bg-white border rounded-lg p-12 text-center text-slate-400">
          未処理の下書きはありません
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.map((d) => (
            <DraftCard
              key={`${d.id}-${d.updated_at}`}
              draft={d}
              company={{ id: d.lead_id, name: d.leads?.company_name ?? "（不明）" }}
              contactFormUrl={d.leads?.contact_form_url}
              compact
              onChange={(prev, next) =>
                // 承認・破棄したら未処理一覧から外す
                setDrafts((list) =>
                  next && next.status === "draft"
                    ? list.map((x) => (x.id === prev.id ? { ...x, ...next } : x))
                    : list.filter((x) => x.id !== prev.id)
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
