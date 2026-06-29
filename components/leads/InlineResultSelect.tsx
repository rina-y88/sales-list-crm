"use client";

import { useState } from "react";
import { toast } from "sonner";
import { updateCallLog } from "@/actions/callLogs";
import type { CallResultOption } from "@/actions/callResultOptions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const RESULT_COLORS: Record<string, string> = {
  アポOK:   "bg-green-100 text-green-700 border border-green-200",
  訪問済:   "bg-blue-100 text-blue-700 border border-blue-200",
  受注:     "bg-emerald-100 text-emerald-700 border border-emerald-200",
  失注:     "bg-red-100 text-red-600 border border-red-200",
  折TELあり:"bg-yellow-100 text-yellow-700 border border-yellow-200",
  NG:       "bg-slate-200 text-slate-600 border border-slate-300",
  不在:     "bg-orange-100 text-orange-600 border border-orange-200",
  担当不在: "bg-orange-100 text-orange-600 border border-orange-200",
  留守電:   "bg-purple-100 text-purple-600 border border-purple-200",
  番号不明: "bg-slate-100 text-slate-500 border border-slate-200",
  その他:   "bg-slate-100 text-slate-500 border border-slate-200",
};
const DEFAULT_COLOR = "bg-slate-100 text-slate-600 border border-slate-200";

interface Props {
  callLogId: string;
  leadId: string;
  value: string | null;
  options: CallResultOption[];
  onChange: (newValue: string) => void;
}

export function InlineResultSelect({ callLogId, leadId, value, options, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleChange(newVal: string | null) {
    if (!newVal || newVal === value) { setOpen(false); return; }
    setSaving(true);
    try {
      await updateCallLog(callLogId, leadId, { result: newVal });
      onChange(newVal);
    } catch {
      toast.error("更新に失敗しました");
    } finally {
      setSaving(false);
      setOpen(false);
    }
  }

  const colorClass = value ? (RESULT_COLORS[value] ?? DEFAULT_COLOR) : "";

  return (
    <Select open={open} onOpenChange={setOpen} value={value ?? ""} onValueChange={handleChange}>
      <SelectTrigger className="h-auto border-0 shadow-none p-0 focus:ring-0 w-auto bg-transparent">
        <SelectValue>
          {saving ? (
            <span className="text-xs text-slate-400 px-2 py-0.5">保存中…</span>
          ) : value ? (
            <span className={`text-xs font-medium px-2 py-0.5 rounded cursor-pointer hover:opacity-80 transition-opacity ${colorClass}`}>
              {value} ✎
            </span>
          ) : (
            <span className="text-xs text-slate-300 border border-dashed border-slate-300 px-2 py-0.5 rounded cursor-pointer hover:border-slate-400 hover:text-slate-400 transition-colors">
              ＋ 結果
            </span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt.id} value={opt.label}>
            <span className={`text-xs font-medium px-2 py-0.5 rounded ${RESULT_COLORS[opt.label] ?? DEFAULT_COLOR}`}>
              {opt.label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
