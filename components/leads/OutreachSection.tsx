"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  createOutreachLog,
  updateOutreachLog,
  deleteOutreachLog,
} from "@/actions/outreachLogs";
import type { Lead, OutreachLog, OutreachChannel } from "@/types/database";
import { OUTREACH_STATUS_BY_CHANNEL } from "@/types/database";
import {
  buildMailtoUrl,
  renderTemplate,
  builtinTemplate,
  BUILTIN_TEMPLATE_ID,
  type OutreachTemplate,
  type TemplateChannel,
  resolveFormUrl,
  templateVarsFromLead,
} from "@/lib/outreach-templates";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import {
  setDefaultOutreachTemplate,
  type OutreachTemplatesResult,
} from "@/actions/outreachTemplates";
import { OutreachTemplatesDialog } from "@/components/settings/OutreachTemplatesDialog";
import { getOutreachBlockReasons } from "@/lib/outreach-guard";
import {
  buildAutofillPayload,
  newAutofillRequestId,
  openFormWithAutofill,
  useAutofillExtension,
} from "@/lib/form-autofill";
import { AD_REFUSAL_EVENT, type AdRefusalEventDetail } from "@/components/AdRefusalReporter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Props {
  leadId: string;
  lead: Pick<
    Lead,
    | "company_name"
    | "representative_name"
    | "industry"
    | "email"
    | "contact_form_url"
    | "website"
    | "status"
    | "opted_out_at"
    | "ad_refusal"
    | "email_source"
  >;
  initialLogs: OutreachLog[];
  staff?: string[];
  outreachTemplates?: OutreachTemplatesResult;
  onStatusChange?: (status: string) => void;
  /** 拡張がフォームで営業お断りを見つけて自動でチェックしたとき（null はチェックを外した） */
  onAdRefusalDetected?: (note: string | null) => void;
}

const FALLBACK_TEMPLATES: OutreachTemplatesResult = {
  form: { templates: [builtinTemplate("form")], defaultId: BUILTIN_TEMPLATE_ID },
  email: { templates: [builtinTemplate("email")], defaultId: BUILTIN_TEMPLATE_ID },
};

function pickTemplate(list: OutreachTemplate[], id: string): OutreachTemplate {
  return list.find((t) => t.id === id) ?? list[0];
}

const CHANNEL_LABEL: Record<OutreachChannel, string> = {
  email: "メール",
  form: "フォーム",
  dm: "DM",
};

const CHANNEL_COLOR: Record<OutreachChannel, string> = {
  email: "bg-blue-100 text-blue-800 border-blue-200",
  form: "bg-violet-100 text-violet-800 border-violet-200",
  dm: "bg-pink-100 text-pink-800 border-pink-200",
};

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function OutreachSection({
  leadId,
  lead,
  initialLogs,
  staff = [DEFAULT_STAFF_NAME],
  outreachTemplates = FALLBACK_TEMPLATES,
  onStatusChange,
  onAdRefusalDetected,
}: Props) {
  const vars = templateVarsFromLead(lead);
  const [logs, setLogs] = useState<OutreachLog[]>(initialLogs);
  const [activeTab, setActiveTab] = useState<"email" | "form">(() =>
    lead.email?.trim() ? "email" : "form"
  );
  const [sending, setSending] = useState(false);

  const [templates, setTemplates] = useState<Record<TemplateChannel, OutreachTemplate[]>>({
    form: outreachTemplates.form.templates,
    email: outreachTemplates.email.templates,
  });
  const [templateIds, setTemplateIds] = useState<Record<TemplateChannel, string>>({
    form: outreachTemplates.form.defaultId,
    email: outreachTemplates.email.defaultId,
  });
  const [templateDialog, setTemplateDialog] = useState<TemplateChannel | null>(null);
  const currentTemplate = (ch: TemplateChannel) => pickTemplate(templates[ch], templateIds[ch]);

  const [emailSubject, setEmailSubject] = useState(() =>
    renderTemplate(currentTemplate("email").subject ?? "", vars)
  );
  const [emailBody, setEmailBody] = useState(() =>
    renderTemplate(currentTemplate("email").body, vars)
  );
  const [formBody, setFormBody] = useState(() =>
    renderTemplate(currentTemplate("form").body, vars)
  );

  function applyTemplate(t: OutreachTemplate) {
    setTemplateIds((prev) => ({ ...prev, [t.channel]: t.id }));
    if (t.channel === "email") {
      setEmailSubject(renderTemplate(t.subject ?? "", vars));
      setEmailBody(renderTemplate(t.body, vars));
    } else {
      setFormBody(renderTemplate(t.body, vars));
    }
  }

  /** テンプレートを選ぶ（次回からこれが最初に選ばれる） */
  function chooseTemplate(channel: TemplateChannel, id: string) {
    const t = templates[channel].find((x) => x.id === id);
    if (!t) return;
    applyTemplate(t);
    setDefaultOutreachTemplate(channel, id).catch(() => {
      toast.error("テンプレートの選択を保存できませんでした");
    });
  }

  const [editLog, setEditLog] = useState<OutreachLog | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OutreachLog | null>(null);
  const [deleting, setDeleting] = useState(false);

  const formUrl = resolveFormUrl(lead);
  const autofill = useAutofillExtension();
  const emailBlockReasons = getOutreachBlockReasons(lead, "email");
  const formBlockReasons = getOutreachBlockReasons(lead, "form");

  async function handleEmailSend() {
    const email = lead.email?.trim();
    if (!email) {
      toast.error("メールアドレスを基本情報に入力してください");
      return;
    }
    if (emailBlockReasons.length > 0) {
      toast.error(emailBlockReasons.join(" / "));
      return;
    }
    setSending(true);
    try {
      const saved = await createOutreachLog(leadId, {
        channel: "email",
        subject: emailSubject,
        body: emailBody,
        staff_name: staff[0],
      });
      window.location.href = buildMailtoUrl(email, emailSubject, emailBody);
      setLogs((prev) => [saved, ...prev]);
      onStatusChange?.(OUTREACH_STATUS_BY_CHANNEL.email);
      toast.success("メール送信を記録しました（メールアプリが開きます）");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "記録に失敗しました");
    } finally {
      setSending(false);
    }
  }

  // 拡張で開いたフォーム：営業お断りが見つかったら、そのとき作った送信記録を取り消す
  const openedForms = useRef(
    new Map<string, { log: Promise<OutreachLog | null>; body: string; removed?: boolean }>()
  );
  const onAdRefusalRef = useRef(onAdRefusalDetected);
  useEffect(() => {
    onAdRefusalRef.current = onAdRefusalDetected;
  });

  useEffect(() => {
    async function handle(e: Event) {
      const { leadId: target, requestId, note } = (e as CustomEvent<AdRefusalEventDetail>).detail;
      if (target !== leadId) return;
      onAdRefusalRef.current?.(note);
      const opened = openedForms.current.get(requestId);
      if (!opened) return;
      const log = await opened.log;
      if (!log) return;
      try {
        if (note !== null && !opened.removed) {
          // 入力も送信もしていないので、送信記録を消す
          await deleteOutreachLog(log.id, leadId);
          opened.removed = true;
          setLogs((prev) => prev.filter((l) => l.id !== log.id));
          toast.info("このフォームの送信記録を取り消しました");
        } else if (note === null && opened.removed) {
          // 読み違いとして入力した：送信記録を戻す
          const saved = await createOutreachLog(leadId, {
            channel: "form",
            body: opened.body,
            staff_name: log.staff_name ?? staff[0],
          });
          opened.removed = false;
          setLogs((prev) => [saved, ...prev]);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "送信記録を更新できませんでした");
      }
    }
    window.addEventListener(AD_REFUSAL_EVENT, handle);
    return () => window.removeEventListener(AD_REFUSAL_EVENT, handle);
  }, [leadId, staff]);

  async function handleFormSend() {
    if (!formUrl) {
      toast.error("問い合わせフォームURLまたはWebサイトを入力してください");
      return;
    }
    if (formBlockReasons.length > 0) {
      toast.error(formBlockReasons.join(" / "));
      return;
    }
    setSending(true);
    const requestId = newAutofillRequestId();
    let resolveLog: (log: OutreachLog | null) => void = () => {};
    if (autofill) {
      openedForms.current.set(requestId, {
        log: new Promise((r) => (resolveLog = r)),
        body: formBody,
      });
    }
    try {
      // クリップボード・新規タブはクリック直後でないとブロックされるため先に実行
      if (autofill) {
        // 拡張がタブを開いて入力する（拡張側で開くのでポップアップブロックはかからない）
        navigator.clipboard.writeText(formBody).catch(() => {});
        await openFormWithAutofill(formUrl, buildAutofillPayload(formBody), {
          leadId,
          id: requestId,
        });
      } else {
        await navigator.clipboard.writeText(formBody);
        window.open(formUrl, "_blank", "noopener,noreferrer");
      }
      const saved = await createOutreachLog(leadId, {
        channel: "form",
        body: formBody,
        staff_name: staff[0],
      }).catch((err) => {
        resolveLog(null);
        throw err;
      });
      resolveLog(saved);
      setLogs((prev) => [saved, ...prev]);
      onStatusChange?.(OUTREACH_STATUS_BY_CHANNEL.form);
      toast.success(
        autofill
          ? "フォームを開いて入力しました。内容を確認して、送信はご自身で押してください"
          : "文面をコピーしました。フォームを開いて貼り付けて送信してください"
      );
    } catch (err) {
      resolveLog(null);
      toast.error(err instanceof Error ? err.message : "記録に失敗しました");
    } finally {
      setSending(false);
    }
  }

  async function toggleReply(log: OutreachLog) {
    const next = !log.reply_received;
    try {
      await updateOutreachLog(log.id, leadId, {
        reply_received: next,
        result: next ? "返信あり" : null,
      });
      setLogs((prev) =>
        prev.map((l) =>
          l.id === log.id
            ? { ...l, reply_received: next, result: next ? "返信あり" : null }
            : l
        )
      );
      if (next) onStatusChange?.("返信あり");
    } catch {
      toast.error("更新に失敗しました");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteOutreachLog(deleteTarget.id, leadId);
      setLogs((prev) => prev.filter((l) => l.id !== deleteTarget.id));
      toast.success("履歴を削除しました");
    } catch {
      toast.error("削除に失敗しました");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const emailLogs = logs.filter((l) => l.channel === "email");
  const formLogs = logs.filter((l) => l.channel === "form");

  return (
    <div className="bg-white border rounded-lg p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-semibold text-slate-700">
          アウトリーチ（メール・フォーム）
          <span className="ml-2 text-sm text-slate-400 font-normal">
            ({logs.length} 件)
          </span>
        </h2>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={activeTab === "email" ? "default" : "outline"}
            onClick={() => setActiveTab("email")}
          >
            ✉ メール
          </Button>
          <Button
            size="sm"
            variant={activeTab === "form" ? "default" : "outline"}
            onClick={() => setActiveTab("form")}
          >
            📝 フォーム
          </Button>
        </div>
      </div>
      <Separator />

      {activeTab === "email" ? (
        <div className="space-y-4">
          {!lead.email?.trim() && (
            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-3">
              メールアドレスが未入力です。基本情報に追加するか、右上の「フォーム」から送ってください。
              <button
                type="button"
                className="ml-2 text-violet-700 underline"
                onClick={() => setActiveTab("form")}
              >
                フォームへ
              </button>
            </p>
          )}
          <BlockNotice reasons={emailBlockReasons} />
          <TemplatePicker
            templates={templates.email}
            value={currentTemplate("email").id}
            onChange={(id) => chooseTemplate("email", id)}
            onEdit={() => setTemplateDialog("email")}
          />
          <div className="space-y-1">
            <Label>件名</Label>
            <Input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>本文</Label>
            <Textarea
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              rows={10}
              className="font-mono text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={handleEmailSend}
              disabled={sending || !lead.email?.trim() || emailBlockReasons.length > 0}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {sending ? "処理中..." : "✉ メール送信して記録"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => applyTemplate(currentTemplate("email"))}
            >
              文面をリセット
            </Button>
          </div>
          {emailLogs.length > 0 && (
            <LogList
              logs={emailLogs}
              onToggleReply={toggleReply}
              onEdit={setEditLog}
              onDelete={setDeleteTarget}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {!formUrl && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded p-3">
              問い合わせフォームURL または Webサイトを基本情報に入力してください。
            </p>
          )}
          <BlockNotice reasons={formBlockReasons} />
          {formUrl && (
            <p className="text-xs text-slate-500">
              送信先:{" "}
              <a
                href={formUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline break-all"
              >
                {formUrl}
              </a>
            </p>
          )}
          <TemplatePicker
            templates={templates.form}
            value={currentTemplate("form").id}
            onChange={(id) => chooseTemplate("form", id)}
            onEdit={() => setTemplateDialog("form")}
          />
          <div className="space-y-1">
            <Label>フォーム用本文（クリップボードにコピー）</Label>
            <Textarea
              value={formBody}
              onChange={(e) => setFormBody(e.target.value)}
              rows={10}
              className="font-mono text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={handleFormSend}
              disabled={sending || !formUrl || formBlockReasons.length > 0}
              className="bg-violet-600 hover:bg-violet-700"
            >
              {sending ? "処理中..." : autofill ? "📝 フォームを開いて自動入力＋送信記録" : "📝 フォームを開いて送信記録"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => applyTemplate(currentTemplate("form"))}
            >
              文面をリセット
            </Button>
          </div>
          {formLogs.length > 0 && (
            <LogList
              logs={formLogs}
              onToggleReply={toggleReply}
              onEdit={setEditLog}
              onDelete={setDeleteTarget}
            />
          )}
        </div>
      )}

      {templateDialog && (
        <OutreachTemplatesDialog
          key={templateDialog}
          channel={templateDialog}
          onClose={() => setTemplateDialog(null)}
          templates={templates[templateDialog]}
          initialId={currentTemplate(templateDialog).id}
          previewVars={vars}
          onChange={(next, saved) => {
            const channel = templateDialog;
            setTemplates((prev) => ({ ...prev, [channel]: next }));
            if (saved) {
              // 保存・追加したテンプレートを選んで本文に反映し、次回のデフォルトにもする
              applyTemplate(saved);
              setDefaultOutreachTemplate(channel, saved.id).catch(() => {});
            } else if (!next.some((t) => t.id === templateIds[channel]) && next[0]) {
              applyTemplate(next[0]);
            }
          }}
        />
      )}

      {/* 編集ダイアログ */}
      {editLog && (
        <EditLogDialog
          log={editLog}
          leadId={leadId}
          onClose={() => setEditLog(null)}
          onSaved={(updated) => {
            setLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
            setEditLog(null);
          }}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>送信履歴の削除</AlertDialogTitle>
            <AlertDialogDescription>
              この送信履歴を削除します。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>キャンセル</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting ? "削除中..." : "削除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function TemplatePicker({
  templates,
  value,
  onChange,
  onEdit,
}: {
  templates: OutreachTemplate[];
  value: string;
  onChange: (id: string) => void;
  onEdit: () => void;
}) {
  return (
    <div className="space-y-1">
      <Label>テンプレート</Label>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm"
        >
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <Button type="button" variant="outline" size="sm" onClick={onEdit}>
          テンプレートを編集・追加
        </Button>
      </div>
      <p className="text-xs text-slate-400">選んだテンプレートは次回から最初に選ばれます。</p>
    </div>
  );
}

function BlockNotice({ reasons }: { reasons: string[] }) {
  if (reasons.length === 0) return null;
  return (
    <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-3 space-y-1">
      <p className="font-medium">送信できません</p>
      <ul className="list-disc pl-5">
        {reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </div>
  );
}

function LogList({
  logs,
  onToggleReply,
  onEdit,
  onDelete,
}: {
  logs: OutreachLog[];
  onToggleReply: (log: OutreachLog) => void;
  onEdit: (log: OutreachLog) => void;
  onDelete: (log: OutreachLog) => void;
}) {
  return (
    <div className="space-y-2 pt-2">
      <p className="text-xs font-medium text-slate-500">送信履歴</p>
      {logs.map((log) => (
        <div key={log.id} className="border rounded-lg p-3 text-sm space-y-2 hover:bg-slate-50">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium">{fmt(log.sent_at)}</span>
              <Badge variant="outline" className={CHANNEL_COLOR[log.channel]}>
                {CHANNEL_LABEL[log.channel]}
              </Badge>
              {log.staff_name && (
                <span className="text-xs bg-slate-100 px-2 py-0.5 rounded">{log.staff_name}</span>
              )}
              {log.reply_received && (
                <Badge className="bg-green-100 text-green-800 border-green-200">返信あり</Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={log.reply_received}
                  onChange={() => onToggleReply(log)}
                  className="rounded"
                />
                返信
              </label>
              <button onClick={() => onEdit(log)} className="text-xs text-blue-600 hover:underline">
                編集
              </button>
              <button onClick={() => onDelete(log)} className="text-xs text-red-500 hover:underline">
                削除
              </button>
            </div>
          </div>
          {log.subject && <p className="text-xs text-slate-600">件名: {log.subject}</p>}
          {log.body && (
            <p className="text-xs text-slate-600 whitespace-pre-wrap line-clamp-3 border-t pt-2">
              {log.body}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function EditLogDialog({
  log,
  leadId,
  onClose,
  onSaved,
}: {
  log: OutreachLog;
  leadId: string;
  onClose: () => void;
  onSaved: (log: OutreachLog) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [replyContent, setReplyContent] = useState(log.reply_content ?? "");
  const [memo, setMemo] = useState(log.memo ?? "");
  const [replyReceived, setReplyReceived] = useState(log.reply_received);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateOutreachLog(log.id, leadId, {
        reply_received: replyReceived,
        reply_content: replyContent || null,
        result: replyReceived ? "返信あり" : null,
        memo: memo || null,
      });
      onSaved({
        ...log,
        reply_received: replyReceived,
        reply_content: replyContent || null,
        result: replyReceived ? "返信あり" : null,
        memo: memo || null,
      });
      toast.success("更新しました");
    } catch {
      toast.error("更新に失敗しました");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>送信履歴の編集</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={replyReceived}
              onChange={(e) => setReplyReceived(e.target.checked)}
            />
            返信あり
          </label>
          <div className="space-y-1">
            <Label>返信内容</Label>
            <Textarea value={replyContent} onChange={(e) => setReplyContent(e.target.value)} rows={4} />
          </div>
          <div className="space-y-1">
            <Label>メモ</Label>
            <Textarea value={memo} onChange={(e) => setMemo(e.target.value)} rows={2} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>キャンセル</Button>
            <Button type="submit" disabled={saving}>{saving ? "保存中..." : "保存"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
