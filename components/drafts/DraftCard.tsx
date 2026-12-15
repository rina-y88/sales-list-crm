"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  approveDraft,
  discardDraft,
  markDraftSent,
  regenerateDraft,
  saveDraftContent,
} from "@/actions/outreachDrafts";
import type { OutreachDraft, OutreachLog } from "@/types/database";
import { DRAFT_ENTRY_LABEL } from "@/types/database";
import {
  buildAutofillPayload,
  openFormWithAutofill,
  useAutofillExtension,
} from "@/lib/form-autofill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  draft: OutreachDraft;
  /** 一覧ページ用：会社名とリンクを出す */
  company?: { id: string; name: string };
  contactFormUrl?: string | null;
  sent?: boolean;
  /** 一覧ページ用：本文は折りたたみ、承認・破棄だけ */
  compact?: boolean;
  /** 下書きが変わった（承認・破棄・作り直しで別の下書きになった場合は next） */
  onChange?: (prev: OutreachDraft, next: OutreachDraft | null) => void;
  onSent?: (log: OutreachLog) => void;
}

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700 border-slate-200",
  approved: "bg-green-100 text-green-800 border-green-200",
  discarded: "bg-slate-100 text-slate-400 border-slate-200",
};
const STATUS_LABEL: Record<string, string> = {
  draft: "下書き",
  approved: "承認済み",
  discarded: "破棄",
};

function Chip({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${className}`}>
      {children}
    </span>
  );
}

export function DraftCard({
  draft,
  company,
  contactFormUrl,
  sent = false,
  compact = false,
  onChange,
  onSent,
}: Props) {
  const [subject, setSubject] = useState(draft.subject ?? "");
  const [body, setBody] = useState(draft.body ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(!compact);
  const autofill = useAutofillExtension();

  const dirty = subject !== (draft.subject ?? "") || body !== (draft.body ?? "");
  const isEmail = draft.channel === "email";
  const editable = draft.status === "draft";
  const content = { subject: isEmail ? subject || null : null, body };

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  }

  const handleSave = () =>
    run("save", async () => {
      const res = await saveDraftContent(draft.id, content);
      if (!res.ok) return setError(res.reason);
      toast.success("下書きを保存しました");
      onChange?.(draft, res.draft);
    });

  const handleApprove = () =>
    run("approve", async () => {
      const res = await approveDraft(draft.id, content);
      if (!res.ok) return setError(res.reason);
      toast.success("承認しました");
      onChange?.(draft, res.draft);
    });

  const handleDiscard = () =>
    run("discard", async () => {
      const res = await discardDraft(draft.id);
      if (!res.ok) return setError(res.reason);
      toast.success("破棄しました");
      onChange?.(draft, null);
    });

  const handleRegenerate = () =>
    run("regenerate", async () => {
      const res = await regenerateDraft(draft.id);
      if (!res.ok) {
        // 元の下書きは破棄済み
        onChange?.(draft, null);
        toast.error(`作り直せませんでした：${res.reason}`);
        return;
      }
      toast.success("作り直しました");
      onChange?.(draft, res.draft);
    });

  const handleMarkSent = () =>
    run("sent", async () => {
      const res = await markDraftSent(draft.id);
      if (!res.ok) return setError(res.reason);
      toast.success("送信済みとして記録しました");
      onSent?.(res.log);
    });

  async function handleOpenForm() {
    if (!contactFormUrl) return;
    // 自動入力できなかった欄のために、本文もコピーしておく（クリック直後でないと失敗する）
    navigator.clipboard.writeText(draft.body ?? "").catch(() => {});
    try {
      await openFormWithAutofill(contactFormUrl, buildAutofillPayload(draft.body ?? "", draft.subject), {
        leadId: draft.lead_id,
      });
      toast.success("フォームを開いて入力しました。内容を確認して、送信はご自身で押してください");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "フォームを開けませんでした");
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label}をコピーしました`);
    } catch {
      toast.error("コピーできませんでした");
    }
  }

  return (
    <div className="border rounded-lg p-4 space-y-3 bg-white">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {company && (
            <Link href={`/leads/${company.id}`} className="font-medium text-blue-600 hover:underline">
              {company.name}
            </Link>
          )}
          <Chip className="bg-slate-50 text-slate-700 border-slate-200">{draft.step}通目</Chip>
          <Chip className="bg-amber-50 text-amber-800 border-amber-200">
            {DRAFT_ENTRY_LABEL[draft.entry]}
          </Chip>
          <Chip
            className={
              isEmail
                ? "bg-blue-100 text-blue-800 border-blue-200"
                : "bg-violet-100 text-violet-800 border-violet-200"
            }
          >
            {isEmail ? "メール" : "フォーム"}
          </Chip>
          {sent ? (
            <Chip className="bg-blue-600 text-white border-blue-600">送信済み</Chip>
          ) : (
            <Chip className={STATUS_STYLE[draft.status]}>{STATUS_LABEL[draft.status]}</Chip>
          )}
        </div>
        <span className="text-xs text-slate-400">
          {new Date(draft.created_at).toLocaleString("ja-JP")}
          {draft.model ? ` ・ ${draft.model}` : ""}
        </span>
      </div>

      {compact && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-xs text-blue-600 hover:underline"
        >
          {expanded ? "本文を閉じる" : "本文を見る・編集する"}
        </button>
      )}

      {expanded && (
        <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
          <div className="space-y-3 min-w-0">
            {isEmail && (
              <div className="space-y-1">
                <Label>件名</Label>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  readOnly={!editable}
                />
              </div>
            )}
            <div className="space-y-1">
              <Label>本文</Label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                readOnly={!editable}
                rows={14}
                className="font-mono text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">AIがサイトで確認した事実</p>
            {draft.observations.length === 0 ? (
              <p className="text-xs text-slate-400 bg-slate-50 border rounded p-2">
                なし（サイトの事実は本文に入っていません）
              </p>
            ) : (
              <ul className="space-y-2">
                {draft.observations.map((o, i) => (
                  <li key={i} className="text-xs bg-yellow-50 border border-yellow-200 rounded p-2 space-y-1">
                    <p className="text-slate-700">{o.fact}</p>
                    <a
                      href={o.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline break-all"
                    >
                      {o.source_url}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[11px] text-slate-400">
              承認する前に、リンク先で事実が合っているか確認してください。
            </p>
          </div>
        </div>
      )}

      {!sent && draft.status === "approved" && !isEmail && contactFormUrl && !autofill && (
        <p className="text-xs text-slate-500">
          Chrome拡張「PiscaCreate フォーム自動入力」を入れると、フォームを開いたときに会社名・お名前・本文などが自動で入ります（extension/README.md）。
        </p>
      )}

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>
      )}

      {!sent && (
        <div className="flex flex-wrap gap-2">
          {draft.status === "draft" && (
            <>
              <Button size="sm" onClick={handleApprove} disabled={!!busy}>
                {busy === "approve" ? "承認中..." : "承認"}
              </Button>
              {expanded && dirty && (
                <Button size="sm" variant="outline" onClick={handleSave} disabled={!!busy}>
                  {busy === "save" ? "保存中..." : "編集を保存"}
                </Button>
              )}
              {!compact && (
                <Button size="sm" variant="outline" onClick={handleRegenerate} disabled={!!busy}>
                  {busy === "regenerate" ? "作り直し中..." : "作り直す"}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="text-red-600 border-red-200 hover:bg-red-50"
                onClick={handleDiscard}
                disabled={!!busy}
              >
                {busy === "discard" ? "破棄中..." : "破棄"}
              </Button>
            </>
          )}

          {draft.status === "approved" && (
            <>
              {isEmail && (
                <Button size="sm" variant="outline" onClick={() => copy(draft.subject ?? "", "件名")}>
                  件名をコピー
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => copy(draft.body ?? "", "本文")}>
                本文をコピー
              </Button>
              {!isEmail && contactFormUrl && autofill && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-violet-700 border-violet-200 hover:bg-violet-50"
                  onClick={handleOpenForm}
                >
                  フォームを開いて自動入力 ↗
                </Button>
              )}
              {!isEmail && contactFormUrl && !autofill && (
                <a
                  href={contactFormUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center text-sm px-3 rounded-md border text-violet-700 border-violet-200 hover:bg-violet-50"
                >
                  フォームを開く ↗
                </a>
              )}
              <Button
                size="sm"
                onClick={handleMarkSent}
                disabled={!!busy}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {busy === "sent" ? "記録中..." : "送信済みにする"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-red-600 border-red-200 hover:bg-red-50"
                onClick={handleDiscard}
                disabled={!!busy}
              >
                破棄
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
