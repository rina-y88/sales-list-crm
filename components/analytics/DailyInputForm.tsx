"use client";

import { useState } from "react";
import { toast } from "sonner";
import { upsertDailyStat } from "@/actions/analytics";
import type { DailyStat } from "@/types/analytics";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

interface Props {
  staffList: string[];
  onSaved: (stat: DailyStat) => void;
  initial?: DailyStat;
}

const FIELDS: { key: keyof DailyStat; label: string; required?: boolean }[] = [
  { key: "calls",           label: "コール数",       required: true },
  { key: "conversations",   label: "対話数" },
  { key: "hits",            label: "HIT数" },
  { key: "closings",        label: "CL数" },
  { key: "appointments",    label: "アポ数" },
  { key: "adoptions",       label: "採用数" },
  { key: "completed_lists", label: "完了リスト数" },
];

export function DailyInputForm({ staffList, onSaved, initial }: Props) {
  const today = new Date().toISOString().split("T")[0];
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    date: initial?.date ?? today,
    staff_name: initial?.staff_name ?? (staffList[0] ?? DEFAULT_STAFF_NAME),
    calls: initial?.calls ?? 0,
    conversations: initial?.conversations ?? 0,
    hits: initial?.hits ?? 0,
    closings: initial?.closings ?? 0,
    appointments: initial?.appointments ?? 0,
    adoptions: initial?.adoptions ?? 0,
    completed_lists: initial?.completed_lists ?? "",
  });

  function setNum(key: string, v: string) {
    setForm((p) => ({ ...p, [key]: v === "" ? "" : Number(v) }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        date: form.date,
        staff_name: form.staff_name,
        calls: Number(form.calls) || 0,
        conversations: Number(form.conversations) || 0,
        hits: Number(form.hits) || 0,
        closings: Number(form.closings) || 0,
        appointments: Number(form.appointments) || 0,
        adoptions: Number(form.adoptions) || 0,
        completed_lists: form.completed_lists !== "" ? Number(form.completed_lists) : null,
      };
      await upsertDailyStat(payload);
      toast.success("保存しました");
      onSaved({ id: initial?.id ?? crypto.randomUUID(), ...payload });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border rounded-lg p-5 space-y-4"
    >
      <h2 className="font-semibold text-slate-700">日次データ入力</h2>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="space-y-1">
          <Label>日付</Label>
          <Input
            type="date"
            value={form.date}
            onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
            required
          />
        </div>
        <div className="space-y-1">
          <Label>担当者</Label>
          <select
            value={form.staff_name}
            onChange={(e) => setForm((p) => ({ ...p, staff_name: e.target.value }))}
            className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
          >
            {staffList.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
            <option value={form.staff_name}>{form.staff_name}</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-7 gap-3">
        {FIELDS.map(({ key, label }) => (
          <div key={key} className="space-y-1">
            <Label className="text-xs">{label}</Label>
            <Input
              type="number"
              min={0}
              value={form[key as keyof typeof form]}
              onChange={(e) => setNum(key as string, e.target.value)}
              className="h-8 text-center text-sm"
              placeholder="0"
            />
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? "保存中..." : "保存"}
        </Button>
      </div>
    </form>
  );
}
