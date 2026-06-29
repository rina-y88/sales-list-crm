"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createCallLog, updateCallLog } from "@/actions/callLogs";
import type { CallLog } from "@/types/database";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import type { CallResultOption } from "@/actions/callResultOptions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  leadId: string;
  callLog?: CallLog;
  staff?: string[];
  callResultOptions?: CallResultOption[];
}

export function CallLogFormDialog({ open, onClose, onSuccess, leadId, callLog, staff = [DEFAULT_STAFF_NAME], callResultOptions = [] }: Props) {
  const isEdit = !!callLog;
  const [saving, setSaving] = useState(false);

  const todayDate = new Date().toISOString().split("T")[0];
  const nowTime = new Date().toTimeString().slice(0, 5);

  const [form, setForm] = useState<Partial<CallLog>>({
    occurred_at: callLog?.occurred_at
      ? callLog.occurred_at.split("T")[0]
      : todayDate,
    start_time: callLog?.start_time ?? nowTime,
    end_time: callLog?.end_time ?? "",
    staff_name: callLog?.staff_name ?? DEFAULT_STAFF_NAME,
    result: callLog?.result ?? "",
    category: callLog?.category ?? "",
    memo: callLog?.memo ?? "",
    duration_minutes: callLog?.duration_minutes ?? undefined,
    rep_hit: callLog?.rep_hit ?? false,
  });

  function set<K extends keyof CallLog>(key: K, value: CallLog[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        occurred_at: form.occurred_at
          ? new Date(form.occurred_at as string).toISOString()
          : new Date().toISOString(),
        end_time: form.end_time || null,
        duration_minutes: form.duration_minutes ?? null,
        rep_hit: form.rep_hit ?? false,
      };
      if (isEdit && callLog) {
        await updateCallLog(callLog.id, leadId, payload);
        toast.success("通話履歴を更新しました");
      } else {
        await createCallLog(leadId, payload);
        toast.success("通話履歴を追加しました");
      }
      onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "通話履歴を編集" : "通話履歴を追加"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>通話日</Label>
              <Input
                type="date"
                value={
                  typeof form.occurred_at === "string"
                    ? form.occurred_at.split("T")[0]
                    : todayDate
                }
                onChange={(e) => set("occurred_at", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>担当者</Label>
              <Select value={form.staff_name ?? DEFAULT_STAFF_NAME} onValueChange={(v) => set("staff_name", v ?? "")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {staff.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>開始時刻</Label>
              <Input
                type="time"
                value={form.start_time ?? ""}
                onChange={(e) => set("start_time", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>終了時刻</Label>
              <Input
                type="time"
                value={form.end_time ?? ""}
                onChange={(e) => set("end_time", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>結果</Label>
              <Select
                value={form.result ?? ""}
                onValueChange={(v) => set("result", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="選択" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">—</SelectItem>
                  {callResultOptions.map((opt) => (
                    <SelectItem key={opt.id} value={opt.label}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>カテゴリ</Label>
              <Input
                value={form.category ?? ""}
                onChange={(e) => set("category", e.target.value)}
                placeholder="例: 初回, フォロー"
              />
            </div>
            <div className="space-y-1">
              <Label>通話時間 (分)</Label>
              <Input
                type="number"
                min={0}
                step={0.5}
                value={form.duration_minutes ?? ""}
                onChange={(e) =>
                  set("duration_minutes", e.target.value ? Number(e.target.value) : (null as unknown as number))
                }
              />
            </div>
            <div className="col-span-2">
              <label className="flex items-center gap-2 cursor-pointer select-none rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={form.rep_hit ?? false}
                  onChange={(e) => set("rep_hit", e.target.checked)}
                  className="h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-sm font-medium text-amber-900">代表ヒット</span>
                <span className="text-xs text-amber-700/80">代表者・決裁者との接触</span>
              </label>
            </div>
            <div className="col-span-2 space-y-1">
              <Label>メモ</Label>
              <Textarea
                value={form.memo ?? ""}
                onChange={(e) => set("memo", e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              キャンセル
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "保存中..." : "保存"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
