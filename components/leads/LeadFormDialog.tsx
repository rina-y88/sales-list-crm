"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createLead, updateLead } from "@/actions/leads";
import type { Lead } from "@/types/database";
import { PREFECTURES, LEAD_STATUSES, HEAT_RANKS, PRIMARY_CHANNELS } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ComboboxInput } from "@/components/ui/combobox-input";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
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
  lead?: Lead;
  staff?: string[];
  industries?: string[];
  listNames?: string[];
  statusOptions?: { id: string; label: string }[];
  onNewIndustry?: (v: string) => void;
  onNewListName?: (v: string) => void;
}

export function LeadFormDialog({
  open, onClose, onSuccess, lead,
  staff = [DEFAULT_STAFF_NAME], industries = [], listNames = [],
  statusOptions = LEAD_STATUSES.map((l) => ({ id: l, label: l })),
  onNewIndustry, onNewListName,
}: Props) {
  const isEdit = !!lead;
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<Partial<Lead>>({
    company_name: lead?.company_name ?? "",
    representative_name: lead?.representative_name ?? "",
    position: lead?.position ?? "",
    phone: lead?.phone ?? "",
    email: lead?.email ?? "",
    website: lead?.website ?? "",
    contact_form_url: lead?.contact_form_url ?? "",
    google_maps_url: lead?.google_maps_url ?? "",
    instagram_url: lead?.instagram_url ?? "",
    prefecture: lead?.prefecture ?? "",
    address: lead?.address ?? "",
    industry: lead?.industry ?? "",
    status: lead?.status ?? "未対応",
    heat_rank: lead?.heat_rank ?? null,
    primary_channel: lead?.primary_channel ?? "",
    recall_date: lead?.recall_date ?? "",
    recall_time: lead?.recall_time ?? "",
    next_action_date: lead?.next_action_date ?? "",
    next_action_note: lead?.next_action_note ?? "",
    list_name: lead?.list_name ?? "",
    assigned_to: lead?.assigned_to ?? DEFAULT_STAFF_NAME,
    notes: lead?.notes ?? "",
  });

  function set(key: keyof Lead, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.company_name?.trim()) {
      toast.error("会社名は必須です");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        recall_date: form.recall_date || null,
        recall_time: form.recall_time || null,
        next_action_date: form.next_action_date || null,
        primary_channel: form.primary_channel || null,
        contact_form_url: form.contact_form_url || null,
        google_maps_url: form.google_maps_url || null,
        instagram_url: form.instagram_url || null,
        next_action_note: form.next_action_note || null,
      };
      if (isEdit && lead) {
        await updateLead(lead.id, payload);
        toast.success("更新しました");
      } else {
        await createLead(payload);
        toast.success("追加しました");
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
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "リード編集" : "新規リード追加"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 space-y-1">
              <Label>会社名 *</Label>
              <Input
                value={form.company_name ?? ""}
                onChange={(e) => set("company_name", e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>代表者名</Label>
              <Input
                value={form.representative_name ?? ""}
                onChange={(e) => set("representative_name", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>役職</Label>
              <Input
                value={form.position ?? ""}
                onChange={(e) => set("position", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>電話番号</Label>
              <Input
                value={form.phone ?? ""}
                onChange={(e) => set("phone", e.target.value)}
                type="tel"
              />
            </div>
            <div className="space-y-1">
              <Label>メールアドレス</Label>
              <Input
                value={form.email ?? ""}
                onChange={(e) => set("email", e.target.value)}
                type="email"
              />
            </div>
            <div className="space-y-1">
              <Label>Webサイト</Label>
              <Input
                value={form.website ?? ""}
                onChange={(e) => set("website", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>問い合わせフォームURL</Label>
              <Input
                value={form.contact_form_url ?? ""}
                onChange={(e) => set("contact_form_url", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Googleマップ URL</Label>
              <Input
                value={form.google_maps_url ?? ""}
                onChange={(e) => set("google_maps_url", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Instagram URL</Label>
              <Input
                value={form.instagram_url ?? ""}
                onChange={(e) => set("instagram_url", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>主な営業チャネル</Label>
              <Select value={form.primary_channel ?? ""} onValueChange={(v) => set("primary_channel", v ?? "")}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">—</SelectItem>
                  {PRIMARY_CHANNELS.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>業種</Label>
              <ComboboxInput
                value={form.industry ?? ""}
                onChange={(v) => { set("industry", v); onNewIndustry?.(v); }}
                options={industries}
                placeholder="選択または入力"
              />
            </div>
            <div className="space-y-1">
              <Label>都道府県</Label>
              <Select value={form.prefecture ?? ""} onValueChange={(v) => set("prefecture", v ?? "")}>
                <SelectTrigger>
                  <SelectValue placeholder="選択してください" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">—</SelectItem>
                  {PREFECTURES.map((p) => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1">
              <Label>住所</Label>
              <Input
                value={form.address ?? ""}
                onChange={(e) => set("address", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>ステータス</Label>
              <Select value={form.status ?? "未対応"} onValueChange={(v) => set("status", v ?? "未対応")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((s) => (
                    <SelectItem key={s.id} value={s.label}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>激アツ度</Label>
              <Select value={form.heat_rank ?? ""} onValueChange={(v) => set("heat_rank", v ?? "")}>
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">—</SelectItem>
                  {HEAT_RANKS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded ${r.color}`}>{r.label}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>担当者</Label>
              <Select value={form.assigned_to ?? DEFAULT_STAFF_NAME} onValueChange={(v) => set("assigned_to", v ?? "")}>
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
              <Label>再コール日</Label>
              <Input
                type="date"
                value={form.recall_date ?? ""}
                onChange={(e) => set("recall_date", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>次回アクション日</Label>
              <Input
                type="date"
                value={form.next_action_date ?? ""}
                onChange={(e) => set("next_action_date", e.target.value)}
              />
            </div>
            <div className="col-span-2 space-y-1">
              <Label>次回アクション</Label>
              <Input
                value={form.next_action_note ?? ""}
                onChange={(e) => set("next_action_note", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>再コール時刻</Label>
              <Input
                type="time"
                value={form.recall_time ?? ""}
                onChange={(e) => set("recall_time", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>リスト名</Label>
              <ComboboxInput
                value={form.list_name ?? ""}
                onChange={(v) => { set("list_name", v); onNewListName?.(v); }}
                options={listNames}
                placeholder="選択または入力"
              />
            </div>
            <div className="col-span-2 space-y-1">
              <Label>備考</Label>
              <Textarea
                value={form.notes ?? ""}
                onChange={(e) => set("notes", e.target.value)}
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
