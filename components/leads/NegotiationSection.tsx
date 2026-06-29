"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  createNegotiationLog,
  updateNegotiationLog,
  deleteNegotiationLog,
} from "@/actions/negotiation";
import type { NegotiationLog } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  initialLogs: NegotiationLog[];
  staff?: string[];
}

function fmt(date: string) {
  return new Date(date).toLocaleDateString("ja-JP", {
    year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
  });
}

function NegotiationForm({
  log,
  staff,
  leadId,
  onSave,
  onClose,
}: {
  log?: NegotiationLog;
  staff: string[];
  leadId: string;
  onSave: (saved: NegotiationLog) => void;
  onClose: () => void;
}) {
  const today = new Date().toISOString().split("T")[0];
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    occurred_at: log?.occurred_at ?? today,
    staff_name: log?.staff_name ?? (staff[0] ?? ""),
    content: log?.content ?? "",
    next_action: log?.next_action ?? "",
    next_date: log?.next_date ?? "",
    proposed_amount: log?.proposed_amount != null ? String(log.proposed_amount) : "",
    drive_url: log?.drive_url ?? "",
    proposal_url: log?.proposal_url ?? "",
    notebook_lm_url: log?.notebook_lm_url ?? "",
    memo: log?.memo ?? "",
  });

  function set(k: keyof typeof form, v: string) {
    setForm((p) => ({ ...p, [k]: v }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        proposed_amount: form.proposed_amount ? Number(form.proposed_amount) : null,
        next_date: form.next_date || null,
        drive_url: form.drive_url || null,
        proposal_url: form.proposal_url || null,
        notebook_lm_url: form.notebook_lm_url || null,
        memo: form.memo || null,
      };
      if (log) {
        await updateNegotiationLog(log.id, leadId, payload);
        onSave({ ...log, ...payload } as NegotiationLog);
      } else {
        const saved = await createNegotiationLog(leadId, payload);
        onSave(saved);
      }
      toast.success(log ? "更新しました" : "追加しました");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-4 pt-2">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label>商談日</Label>
          <Input type="date" value={form.occurred_at} onChange={(e) => set("occurred_at", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>担当者</Label>
          <select
            value={form.staff_name}
            onChange={(e) => set("staff_name", e.target.value)}
            className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
          >
            {staff.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="col-span-2 space-y-1">
          <Label>商談内容</Label>
          <Textarea value={form.content} onChange={(e) => set("content", e.target.value)} rows={3} />
        </div>
        <div className="space-y-1">
          <Label>次のアクション</Label>
          <Input value={form.next_action} onChange={(e) => set("next_action", e.target.value)} placeholder="例: 見積送付・再訪問" />
        </div>
        <div className="space-y-1">
          <Label>次回日程</Label>
          <Input type="date" value={form.next_date} onChange={(e) => set("next_date", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>提案金額（円）</Label>
          <Input type="number" value={form.proposed_amount} onChange={(e) => set("proposed_amount", e.target.value)} placeholder="0" />
        </div>
        <div className="space-y-1">
          <Label>提案資料 URL（Google Drive）</Label>
          <Input value={form.proposal_url} onChange={(e) => set("proposal_url", e.target.value)} placeholder="https://drive.google.com/..." />
        </div>
        <div className="space-y-1">
          <Label>録音・動画 URL（Google Drive）</Label>
          <Input value={form.drive_url} onChange={(e) => set("drive_url", e.target.value)} placeholder="https://drive.google.com/..." />
        </div>
        <div className="space-y-1">
          <Label>NotebookLM URL</Label>
          <Input value={form.notebook_lm_url} onChange={(e) => set("notebook_lm_url", e.target.value)} placeholder="https://notebooklm.google.com/..." />
        </div>
        <div className="col-span-2 space-y-1">
          <Label>メモ</Label>
          <Textarea value={form.memo} onChange={(e) => set("memo", e.target.value)} rows={2} />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>キャンセル</Button>
        <Button type="submit" disabled={saving}>{saving ? "保存中..." : "保存"}</Button>
      </div>
    </form>
  );
}

export function NegotiationSection({ leadId, initialLogs, staff = [] }: Props) {
  const [logs, setLogs] = useState<NegotiationLog[]>(initialLogs);
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState<NegotiationLog | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<NegotiationLog | null>(null);
  const [deleting, setDeleting] = useState(false);

  function handleSaved(saved: NegotiationLog) {
    setLogs((prev) => {
      const exists = prev.find((l) => l.id === saved.id);
      if (exists) return prev.map((l) => l.id === saved.id ? saved : l);
      return [saved, ...prev];
    });
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteNegotiationLog(deleteTarget.id, leadId);
      setLogs((prev) => prev.filter((l) => l.id !== deleteTarget.id));
      toast.success("削除しました");
    } catch {
      toast.error("削除に失敗しました");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  return (
    <div className="bg-white border rounded-lg p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-slate-700">
          💼 商談記録
          <span className="ml-2 text-sm text-slate-400 font-normal">({logs.length} 件)</span>
        </h2>
        <Button size="sm" onClick={() => { setEditing(undefined); setShowDialog(true); }}>
          + 追加
        </Button>
      </div>
      <Separator />

      {logs.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-6">商談記録がありません</p>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <div key={log.id} className="border rounded-lg p-4 space-y-2 hover:bg-slate-50">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-sm">{fmt(log.occurred_at)}</span>
                  {log.staff_name && (
                    <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">{log.staff_name}</span>
                  )}
                  {log.proposed_amount != null && (
                    <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-medium">
                      ¥{log.proposed_amount.toLocaleString()}
                    </span>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  {log.proposal_url && (
                    <a href={log.proposal_url} target="_blank" rel="noopener noreferrer"
                      className="text-xs text-green-600 hover:underline">
                      📄 提案資料
                    </a>
                  )}
                  {log.notebook_lm_url && (
                    <a href={log.notebook_lm_url} target="_blank" rel="noopener noreferrer"
                      className="text-xs text-purple-600 hover:underline">
                      🤖 NotebookLM
                    </a>
                  )}
                  {log.drive_url && (
                    <a href={log.drive_url} target="_blank" rel="noopener noreferrer"
                      className="text-xs text-blue-500 hover:underline">
                      🎬 録音/動画
                    </a>
                  )}
                  <button onClick={() => { setEditing(log); setShowDialog(true); }}
                    className="text-xs text-blue-600 hover:underline">編集</button>
                  <button onClick={() => setDeleteTarget(log)}
                    className="text-xs text-red-400 hover:underline">削除</button>
                </div>
              </div>
              {log.content && <p className="text-sm text-slate-700 whitespace-pre-wrap">{log.content}</p>}
              {(log.next_action || log.next_date) && (
                <div className="text-xs text-slate-500 flex gap-3">
                  {log.next_action && <span>▶ {log.next_action}</span>}
                  {log.next_date && <span>📅 {fmt(log.next_date)}</span>}
                </div>
              )}
              {log.memo && <p className="text-xs text-slate-400 italic">{log.memo}</p>}
            </div>
          ))}
        </div>
      )}

      <Dialog open={showDialog} onOpenChange={(o) => !o && setShowDialog(false)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "商談記録を編集" : "商談記録を追加"}</DialogTitle>
          </DialogHeader>
          <NegotiationForm
            log={editing}
            staff={staff}
            leadId={leadId}
            onSave={handleSaved}
            onClose={() => setShowDialog(false)}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>商談記録を削除</AlertDialogTitle>
            <AlertDialogDescription>この商談記録を削除します。元に戻せません。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>キャンセル</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}
              className="bg-red-600 hover:bg-red-700">
              {deleting ? "削除中..." : "削除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
