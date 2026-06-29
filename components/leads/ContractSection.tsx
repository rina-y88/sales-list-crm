"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  createContractLog,
  updateContractLog,
  deleteContractLog,
} from "@/actions/contract";
import type { ContractLog } from "@/types/database";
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
  initialLogs: ContractLog[];
  staff?: string[];
}

function fmt(date: string) {
  return new Date(date).toLocaleDateString("ja-JP", {
    year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
  });
}

function ContractForm({
  log,
  logType,
  staff,
  leadId,
  onSave,
  onClose,
}: {
  log?: ContractLog;
  logType: "contract" | "followup";
  staff: string[];
  leadId: string;
  onSave: (saved: ContractLog) => void;
  onClose: () => void;
}) {
  const today = new Date().toISOString().split("T")[0];
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    occurred_at: log?.occurred_at ?? today,
    staff_name: log?.staff_name ?? (staff[0] ?? ""),
    content: log?.content ?? "",
    contract_amount: log?.contract_amount != null ? String(log.contract_amount) : "",
    product_name: log?.product_name ?? "",
    next_follow_date: log?.next_follow_date ?? "",
    drive_url: log?.drive_url ?? "",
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
        log_type: logType,
        ...form,
        contract_amount: form.contract_amount ? Number(form.contract_amount) : null,
        next_follow_date: form.next_follow_date || null,
        drive_url: form.drive_url || null,
        memo: form.memo || null,
      };
      if (log) {
        await updateContractLog(log.id, leadId, payload);
        onSave({ ...log, ...payload } as ContractLog);
      } else {
        const saved = await createContractLog(leadId, payload);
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

  const isContract = logType === "contract";

  return (
    <form onSubmit={handleSave} className="space-y-4 pt-2">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label>{isContract ? "契約日" : "対応日"}</Label>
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

        {isContract && (
          <>
            <div className="space-y-1">
              <Label>契約金額（円）</Label>
              <Input type="number" value={form.contract_amount} onChange={(e) => set("contract_amount", e.target.value)} placeholder="0" />
            </div>
            <div className="space-y-1">
              <Label>商品・プラン名</Label>
              <Input value={form.product_name} onChange={(e) => set("product_name", e.target.value)} />
            </div>
          </>
        )}

        <div className="col-span-2 space-y-1">
          <Label>{isContract ? "契約内容" : "対応内容"}</Label>
          <Textarea value={form.content} onChange={(e) => set("content", e.target.value)} rows={3} />
        </div>

        <div className="space-y-1">
          <Label>次回フォロー日</Label>
          <Input type="date" value={form.next_follow_date} onChange={(e) => set("next_follow_date", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Google Drive URL（録音・資料）</Label>
          <Input value={form.drive_url} onChange={(e) => set("drive_url", e.target.value)} placeholder="https://drive.google.com/..." />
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

export function ContractSection({ leadId, initialLogs, staff = [] }: Props) {
  const [logs, setLogs] = useState<ContractLog[]>(initialLogs);
  const [showDialog, setShowDialog] = useState(false);
  const [dialogType, setDialogType] = useState<"contract" | "followup">("followup");
  const [editing, setEditing] = useState<ContractLog | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<ContractLog | null>(null);
  const [deleting, setDeleting] = useState(false);

  const contractLogs = logs.filter((l) => l.log_type === "contract");
  const followupLogs = logs.filter((l) => l.log_type === "followup");

  function handleSaved(saved: ContractLog) {
    setLogs((prev) => {
      const exists = prev.find((l) => l.id === saved.id);
      if (exists) return prev.map((l) => l.id === saved.id ? saved : l);
      return [...prev, saved].sort((a, b) =>
        new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime()
      );
    });
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteContractLog(deleteTarget.id, leadId);
      setLogs((prev) => prev.filter((l) => l.id !== deleteTarget.id));
      toast.success("削除しました");
    } catch {
      toast.error("削除に失敗しました");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  function openDialog(type: "contract" | "followup", log?: ContractLog) {
    setDialogType(type);
    setEditing(log);
    setShowDialog(true);
  }

  return (
    <div className="bg-white border-2 border-green-200 rounded-lg p-6 space-y-5">
      <h2 className="font-semibold text-slate-700">
        🎉 契約管理
      </h2>
      <Separator />

      {/* 契約情報 */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-slate-600">
            契約情報
            <span className="ml-2 text-slate-400 font-normal">({contractLogs.length} 件)</span>
          </h3>
          <Button size="sm" variant="outline" onClick={() => openDialog("contract")}>
            + 契約情報を追加
          </Button>
        </div>
        {contractLogs.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-3">契約情報が未登録です</p>
        ) : (
          <div className="space-y-2">
            {contractLogs.map((log) => (
              <div key={log.id} className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div className="flex flex-wrap gap-2 items-center">
                    <span className="font-medium text-sm">{fmt(log.occurred_at)}</span>
                    {log.staff_name && (
                      <span className="text-xs bg-white border border-green-200 text-slate-600 px-2 py-0.5 rounded">
                        {log.staff_name}
                      </span>
                    )}
                    {log.contract_amount != null && (
                      <span className="text-sm font-bold text-green-700">
                        ¥{log.contract_amount.toLocaleString()}
                      </span>
                    )}
                    {log.product_name && (
                      <span className="text-xs bg-white border text-slate-600 px-2 py-0.5 rounded">
                        {log.product_name}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {log.drive_url && (
                      <a href={log.drive_url} target="_blank" rel="noopener noreferrer"
                        className="text-xs text-blue-500 hover:underline">🎬 資料</a>
                    )}
                    <button onClick={() => openDialog("contract", log)}
                      className="text-xs text-blue-600 hover:underline">編集</button>
                    <button onClick={() => setDeleteTarget(log)}
                      className="text-xs text-red-400 hover:underline">削除</button>
                  </div>
                </div>
                {log.content && (
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{log.content}</p>
                )}
                {log.next_follow_date && (
                  <p className="text-xs text-slate-500">📅 次回フォロー: {fmt(log.next_follow_date)}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Separator />

      {/* アフターフォロー履歴 */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-slate-600">
            アフターフォロー
            <span className="ml-2 text-slate-400 font-normal">({followupLogs.length} 件)</span>
          </h3>
          <Button size="sm" variant="outline" onClick={() => openDialog("followup")}>
            + フォロー追加
          </Button>
        </div>

        {followupLogs.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-3">フォロー履歴がありません</p>
        ) : (
          <div className="space-y-2">
            {followupLogs.map((log) => (
              <div key={log.id} className="border rounded-lg p-3 space-y-1 hover:bg-slate-50">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap gap-2 items-center">
                    <span className="text-sm font-medium">{fmt(log.occurred_at)}</span>
                    {log.staff_name && (
                      <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                        {log.staff_name}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {log.drive_url && (
                      <a href={log.drive_url} target="_blank" rel="noopener noreferrer"
                        className="text-xs text-blue-500 hover:underline">🎬 録音</a>
                    )}
                    <button onClick={() => openDialog("followup", log)}
                      className="text-xs text-blue-600 hover:underline">編集</button>
                    <button onClick={() => setDeleteTarget(log)}
                      className="text-xs text-red-400 hover:underline">削除</button>
                  </div>
                </div>
                {log.content && <p className="text-sm text-slate-700 whitespace-pre-wrap">{log.content}</p>}
                {log.next_follow_date && (
                  <p className="text-xs text-slate-500">📅 次回: {fmt(log.next_follow_date)}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={showDialog} onOpenChange={(o) => !o && setShowDialog(false)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? (dialogType === "contract" ? "契約情報を編集" : "フォロー記録を編集")
                : (dialogType === "contract" ? "契約情報を登録" : "フォロー記録を追加")}
            </DialogTitle>
          </DialogHeader>
          <ContractForm
            log={editing}
            logType={dialogType}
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
            <AlertDialogTitle>削除の確認</AlertDialogTitle>
            <AlertDialogDescription>この記録を削除します。元に戻せません。</AlertDialogDescription>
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
