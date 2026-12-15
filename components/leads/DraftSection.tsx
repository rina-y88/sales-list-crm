"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createDraftForLead } from "@/actions/outreachDrafts";
import type { DraftEntry, OutreachDraft, OutreachLog } from "@/types/database";
import { DRAFT_ENTRY_LABEL } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { DraftCard } from "@/components/drafts/DraftCard";

interface Props {
  leadId: string;
  initialDrafts: OutreachDraft[];
  initialSentDraftIds: string[];
  contactFormUrl: string | null;
  /** 画面上の入力から、今すぐ止まる理由（配信停止など） */
  blockReasons: string[];
  /** 下書き作成のついでにサイトからフォームURLが見つかったとき */
  onContactFormFound?: (url: string) => void;
  /** 下書き作成中にサイトで営業お断りが見つかり、自動でチェックしたとき */
  onAdRefusalDetected?: (note: string) => void;
  onSent?: (log: OutreachLog) => void;
}

export function DraftSection({
  leadId,
  initialDrafts,
  initialSentDraftIds,
  contactFormUrl,
  blockReasons,
  onContactFormFound,
  onAdRefusalDetected,
  onSent,
}: Props) {
  const [drafts, setDrafts] = useState<OutreachDraft[]>(initialDrafts);
  const [sentIds, setSentIds] = useState<Set<string>>(new Set(initialSentDraftIds));
  const [entry, setEntry] = useState<"" | DraftEntry>("");
  const [creating, setCreating] = useState(false);
  const [reason, setReason] = useState<string | null>(null);

  async function handleCreate() {
    setCreating(true);
    setReason(null);
    try {
      const res = await createDraftForLead(leadId, entry ? { entry } : {});
      if (!res.ok) {
        setReason(res.reason);
        if (res.foundContactFormUrl) onContactFormFound?.(res.foundContactFormUrl);
        if (res.adRefusalNote) onAdRefusalDetected?.(res.adRefusalNote);
        return;
      }
      setDrafts((prev) => [res.draft, ...prev]);
      if (res.foundContactFormUrl) {
        onContactFormFound?.(res.foundContactFormUrl);
        toast.info("サイトから問い合わせフォームURLを見つけて保存しました");
      }
      toast.success(`${res.draft.step}通目の下書きを作りました`);
    } catch (err) {
      setReason(err instanceof Error ? err.message : "下書きの作成に失敗しました");
    } finally {
      setCreating(false);
    }
  }

  function handleChange(prev: OutreachDraft, next: OutreachDraft | null) {
    setDrafts((list) => {
      const rest = list.filter((d) => d.id !== prev.id);
      if (!next || next.status === "discarded") return rest;
      // 作り直しは別の id で返ってくる → 先頭に
      return next.id === prev.id
        ? list.map((d) => (d.id === prev.id ? next : d))
        : [next, ...rest];
    });
  }

  const sorted = [...drafts].sort((a, b) => {
    const as = sentIds.has(a.id) ? 1 : 0;
    const bs = sentIds.has(b.id) ? 1 : 0;
    if (as !== bs) return as - bs;
    return b.created_at.localeCompare(a.created_at);
  });

  return (
    <div className="bg-white border rounded-lg p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="font-semibold text-slate-700">
          AI下書き
          <span className="ml-2 text-sm text-slate-400 font-normal">({drafts.length} 件)</span>
        </h2>
        <div className="flex items-center gap-2 flex-wrap">
          <label className="text-xs text-slate-500">入口</label>
          <select
            value={entry}
            onChange={(e) => setEntry(e.target.value as "" | DraftEntry)}
            className="h-8 text-sm border rounded-md px-2 bg-white"
            disabled={creating}
          >
            <option value="">自動（業種から判定）</option>
            <option value="pisca">{DRAFT_ENTRY_LABEL.pisca}</option>
            <option value="miseshirube">{DRAFT_ENTRY_LABEL.miseshirube}</option>
          </select>
          <Button
            size="sm"
            onClick={handleCreate}
            disabled={creating || blockReasons.length > 0}
            className="bg-amber-500 hover:bg-amber-600 text-white"
          >
            {creating ? "作成中...（30秒ほど）" : "✨ AIで下書きを作る"}
          </Button>
        </div>
      </div>
      <Separator />

      {blockReasons.length > 0 && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-3">
          <p className="font-medium">下書きは作れません</p>
          <ul className="list-disc pl-5">
            {blockReasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      {reason && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-3">
          作りませんでした：{reason}
        </p>
      )}

      <p className="text-xs text-slate-500">
        AIは下書きを作るだけで、送信はしません。内容とサイトの事実を確認してから承認し、実際に送ったら「送信済みにする」を押してください。
      </p>

      {sorted.length > 0 && (
        <div className="space-y-3">
          {sorted.map((d) => (
            <DraftCard
              key={`${d.id}-${d.updated_at}`}
              draft={d}
              contactFormUrl={contactFormUrl}
              sent={sentIds.has(d.id)}
              compact={sentIds.has(d.id)}
              onChange={handleChange}
              onSent={(log) => {
                setSentIds((prev) => new Set(prev).add(d.id));
                onSent?.(log);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
