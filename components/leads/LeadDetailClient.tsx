"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { updateLead } from "@/actions/leads";
import { findContactFormForLead } from "@/actions/contactForm";
import { deleteCallLog, updateCallLog } from "@/actions/callLogs";
import type { Lead, CallLog } from "@/types/database";
import type { OutreachTemplatesResult } from "@/actions/outreachTemplates";
import { PREFECTURES, LEAD_STATUSES, CALL_RESULTS, HEAT_RANKS } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ComboboxInput } from "@/components/ui/combobox-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { CallLogFormDialog } from "./CallLogFormDialog";
import { CallRecordingPanel } from "./CallRecordingPanel";
import { CallLogRecordingBlock } from "./CallLogRecordingBlock";
import { QuickSearchButtons } from "./QuickSearchButtons";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import { InlineResultSelect } from "./InlineResultSelect";
import { NegotiationSection } from "./NegotiationSection";
import { ContractSection } from "./ContractSection";
import { OutreachSection } from "./OutreachSection";
import { DraftSection } from "./DraftSection";
import { getOutreachBlockReasons } from "@/lib/outreach-guard";
import type { CallResultOption } from "@/actions/callResultOptions";
import type { NegotiationLog, ContractLog, OutreachLog, OutreachDraft } from "@/types/database";
import { OUTREACH_STATUS_BY_CHANNEL } from "@/types/database";
import { PRIMARY_CHANNELS, EMAIL_SOURCES } from "@/types/database";
import { ComplianceBadges } from "./ComplianceBadges";

const STATUS_COLORS: Record<string, string> = {
  未対応: "bg-slate-100 text-slate-700 border-slate-200",
  架電済み: "bg-sky-100 text-sky-700 border-sky-200",
  不在: "bg-orange-100 text-orange-700 border-orange-200",
  担当者不在: "bg-orange-100 text-orange-700 border-orange-200",
  資料送付: "bg-indigo-100 text-indigo-700 border-indigo-200",
  フォーム送信済み: "bg-violet-100 text-violet-700 border-violet-200",
  メール送信済み: "bg-blue-100 text-blue-700 border-blue-200",
  DM送信済み: "bg-pink-100 text-pink-700 border-pink-200",
  返信あり: "bg-green-100 text-green-700 border-green-200",
  興味あり: "bg-emerald-100 text-emerald-700 border-emerald-200",
  追客中: "bg-yellow-100 text-yellow-800 border-yellow-200",
  商談化: "bg-amber-100 text-amber-800 border-amber-200",
  受注: "bg-green-100 text-green-800 border-green-200",
  失注: "bg-red-100 text-red-700 border-red-200",
  対象外: "bg-gray-100 text-gray-500 border-gray-200",
  アプローチ中: "bg-blue-100 text-blue-700 border-blue-200",
  商談中: "bg-yellow-100 text-yellow-700 border-yellow-200",
  成約: "bg-green-100 text-green-700 border-green-200",
};

interface Adjacent {
  prevId: string | null;
  nextId: string | null;
  position: number;
  total: number;
}

interface Props {
  lead: Lead & { call_logs: CallLog[]; outreach_logs?: OutreachLog[] };
  adjacent: Adjacent;
  searchQuery: string;
  staff?: string[];
  industries?: string[];
  listNames?: string[];
  callResultOptions?: CallResultOption[];
  statusOptions?: { id: string; label: string }[];
  negotiationLogs?: NegotiationLog[];
  contractLogs?: ContractLog[];
  drafts?: OutreachDraft[];
  sentDraftIds?: string[];
  outreachTemplates?: OutreachTemplatesResult;
}

export function LeadDetailClient({
  lead: initial, adjacent, searchQuery,
  staff = [DEFAULT_STAFF_NAME], industries: initialIndustries = [], listNames: initialListNames = [],
  callResultOptions = [],
  statusOptions = LEAD_STATUSES.map((l) => ({ id: l, label: l })),
  negotiationLogs = [],
  contractLogs = [],
  drafts = [],
  sentDraftIds = [],
  outreachTemplates,
}: Props) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [industries, setIndustries] = useState<string[]>(initialIndustries);
  const [listNames, setListNames] = useState<string[]>(initialListNames);

  function addToOptions(
    value: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) {
    if (value && !list.includes(value)) {
      setter((prev) => [...prev, value].sort((a, b) => a.localeCompare(b, "ja")));
    }
  }
  const [form, setForm] = useState<Partial<Lead>>({
    company_name: initial.company_name,
    representative_name: initial.representative_name ?? "",
    position: initial.position ?? "",
    phone: initial.phone ?? "",
    email: initial.email ?? "",
    website: initial.website ?? "",
    contact_form_url: initial.contact_form_url ?? "",
    google_maps_url: initial.google_maps_url ?? "",
    instagram_url: initial.instagram_url ?? "",
    prefecture: initial.prefecture ?? "",
    address: initial.address ?? "",
    industry: initial.industry ?? "",
    status: initial.status,
    heat_rank: initial.heat_rank ?? null,
    primary_channel: initial.primary_channel ?? "",
    recall_date: initial.recall_date ?? "",
    recall_time: initial.recall_time ?? "",
    next_action_date: initial.next_action_date ?? "",
    next_action_note: initial.next_action_note ?? "",
    list_name: initial.list_name ?? "",
    assigned_to: initial.assigned_to ?? "",
    notes: initial.notes ?? "",
    email_source: initial.email_source ?? null,
    email_source_note: initial.email_source_note ?? "",
    ad_refusal: initial.ad_refusal ?? false,
    opted_out_at: initial.opted_out_at ?? null,
  });

  // 営業お断りの根拠（019 未実行で列がないときは保存しない）
  const hasAdRefusalNote = "ad_refusal_note" in initial;
  const [adRefusalNote, setAdRefusalNote] = useState(initial.ad_refusal_note ?? "");

  /** サイト確認・下書き作成・拡張で「営業お断り」が自動でチェックされたとき */
  function onAdRefusalDetected(note: string | null) {
    setForm((prev) => ({ ...prev, ad_refusal: note !== null }));
    setAdRefusalNote(note ?? "");
  }

  const [callLogs, setCallLogs] = useState<CallLog[]>(initial.call_logs ?? []);
  // 下書きから送信済みにした記録をアウトリーチ履歴に反映するため、ここで持つ
  const [outreachLogs, setOutreachLogs] = useState<OutreachLog[]>(initial.outreach_logs ?? []);
  const [outreachKey, setOutreachKey] = useState(0);
  const [showCallLogDialog, setShowCallLogDialog] = useState(false);
  const [editingCallLog, setEditingCallLog] = useState<CallLog | undefined>();
  const [deleteCallLogTarget, setDeleteCallLogTarget] = useState<CallLog | null>(null);
  const [deletingCallLog, setDeletingCallLog] = useState(false);
  const [togglingRepHitId, setTogglingRepHitId] = useState<string | null>(null);

  function set(key: keyof Lead, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const [findingForm, setFindingForm] = useState(false);
  async function handleFindContactForm() {
    setFindingForm(true);
    try {
      const res = await findContactFormForLead(initial.id, form.website || null);
      if (res.adRefusalNote) {
        onAdRefusalDetected(res.adRefusalNote);
        toast.warning("サイトに営業お断りの記載がありました。「営業お断り」にチェックを入れました", {
          duration: 8000,
        });
      }
      if (!res.ok) {
        toast.error(res.reason);
        return;
      }
      set("contact_form_url", res.url);
      toast.success(
        res.verified
          ? "フォームURLを見つけて保存しました"
          : "それらしいページを保存しました（フォームがあるか開いて確認してください）"
      );
    } catch {
      toast.error("フォームを探せませんでした");
    } finally {
      setFindingForm(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.company_name?.trim()) {
      toast.error("会社名は必須です");
      return;
    }
    setSaving(true);
    try {
      await updateLead(initial.id, {
        ...form,
        recall_date: form.recall_date || null,
        recall_time: form.recall_time || null,
        next_action_date: form.next_action_date || null,
        primary_channel: form.primary_channel || null,
        contact_form_url: form.contact_form_url || null,
        google_maps_url: form.google_maps_url || null,
        instagram_url: form.instagram_url || null,
        next_action_note: form.next_action_note || null,
        email_source: form.email_source || null,
        email_source_note: form.email_source_note || null,
        ad_refusal: form.ad_refusal ?? false,
        ...(hasAdRefusalNote
          ? { ad_refusal_note: form.ad_refusal ? adRefusalNote.trim() || null : null }
          : {}),
        opted_out_at: form.opted_out_at || null,
      });
      toast.success("保存しました");
      // router.refresh() を呼ぶと updated_at が更新されて一覧順が変わり
      // prev/next の位置がずれるため、ここでは再レンダーしない
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCallLog() {
    if (!deleteCallLogTarget) return;
    setDeletingCallLog(true);
    try {
      await deleteCallLog(deleteCallLogTarget.id, initial.id);
      setCallLogs((prev) => prev.filter((cl) => cl.id !== deleteCallLogTarget.id));
      toast.success("通話履歴を削除しました");
    } catch {
      toast.error("削除に失敗しました");
    } finally {
      setDeletingCallLog(false);
      setDeleteCallLogTarget(null);
    }
  }

  async function toggleRepHit(cl: CallLog, checked: boolean) {
    setTogglingRepHitId(cl.id);
    try {
      await updateCallLog(cl.id, initial.id, { rep_hit: checked });
      setCallLogs((prev) =>
        prev.map((c) => (c.id === cl.id ? { ...c, rep_hit: checked } : c))
      );
    } catch {
      toast.error("更新に失敗しました");
    } finally {
      setTogglingRepHitId(null);
    }
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString("ja-JP", {
      year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
    });
  }

  const listHref = `/leads${searchQuery ? `?${searchQuery}` : ""}`;
  const prevHref = adjacent.prevId ? `/leads/${adjacent.prevId}${searchQuery ? `?${searchQuery}` : ""}` : null;
  const nextHref = adjacent.nextId ? `/leads/${adjacent.nextId}${searchQuery ? `?${searchQuery}` : ""}` : null;

  useEffect(() => {
    function shouldIgnore(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return true;
      const t = e.target;
      if (!(t instanceof HTMLElement)) return false;
      if (t.closest("[role='dialog']")) return true;
      if (t.closest("[data-radix-popper-content-wrapper]")) return true;
      const tag = t.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      return t.isContentEditable;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (shouldIgnore(e)) return;

      if (e.key === "ArrowRight" && nextHref) {
        e.preventDefault();
        router.push(nextHref);
      } else if (e.key === "ArrowLeft" && prevHref) {
        e.preventDefault();
        router.push(prevHref);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [prevHref, nextHref, router]);

  return (
    <div className="space-y-6">
      {/* パンくず + 前後ナビ */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Link href={listHref} className="hover:text-blue-600 hover:underline">
            リード一覧
          </Link>
          <span>/</span>
          <span className="text-slate-800 font-medium">{initial.company_name}</span>
          {adjacent.total > 0 && (
            <span className="text-slate-400 ml-1">
              ({adjacent.position} / {adjacent.total})
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 hidden sm:inline mr-1">← → で前後</span>
          {prevHref ? (
            <Link href={prevHref}>
              <Button variant="outline" size="sm">← 前へ</Button>
            </Link>
          ) : (
            <Button variant="outline" size="sm" disabled>← 前へ</Button>
          )}
          <Link href={listHref}>
            <Button variant="ghost" size="sm" className="text-slate-500">一覧</Button>
          </Link>
          {nextHref ? (
            <Link href={nextHref}>
              <Button variant="outline" size="sm">次へ →</Button>
            </Link>
          ) : (
            <Button variant="outline" size="sm" disabled>次へ →</Button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          {initial.customer_no != null && (
            <span className="text-xs font-mono bg-slate-100 text-slate-500 px-2 py-0.5 rounded border">
              #{String(initial.customer_no).padStart(5, "0")}
            </span>
          )}
          <h1 className="text-xl font-semibold">
            {form.company_name || initial.company_name}
          </h1>
          <span
            className={`text-xs font-medium px-2.5 py-1 rounded-full border ${STATUS_COLORS[form.status ?? initial.status] ?? ""}`}
          >
            {form.status ?? initial.status}
          </span>
          <ComplianceBadges lead={form} />
          <QuickSearchButtons
            companyName={form.company_name || initial.company_name}
            address={form.address || initial.address}
          />
        </div>
        {(form.phone || initial.phone) && (
          <a
            href={`tel:${form.phone || initial.phone}`}
            className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-medium text-sm px-4 py-2 rounded-lg transition-colors"
          >
            <span>📞</span>
            <span>{form.phone || initial.phone}</span>
          </a>
        )}
        {(form.email || initial.email) && (
          <a
            href="#outreach-section"
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm px-4 py-2 rounded-lg transition-colors"
          >
            ✉ メール営業
          </a>
        )}
        {(form.contact_form_url || form.website || initial.contact_form_url || initial.website) && (
          <a
            href="#outreach-section"
            className="inline-flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white font-medium text-sm px-4 py-2 rounded-lg transition-colors"
          >
            📝 フォーム営業
          </a>
        )}
      </div>

      {/* リード基本情報フォーム */}
      <form onSubmit={handleSave} className="bg-white border rounded-lg p-6 space-y-5">
        <h2 className="font-semibold text-slate-700">基本情報</h2>
        <Separator />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-1">
            <Label>会社名 *</Label>
            <Input
              value={form.company_name ?? ""}
              onChange={(e) => set("company_name", e.target.value)}
              required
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
            <Label>業種</Label>
            <ComboboxInput
              value={form.industry ?? ""}
              onChange={(v) => { set("industry", v); addToOptions(v, industries, setIndustries); }}
              options={industries}
              placeholder="選択または入力"
            />
          </div>

          <div className="space-y-1">
            <Label>電話番号</Label>
            <div className="flex gap-2">
              <Input
                value={form.phone ?? ""}
                onChange={(e) => set("phone", e.target.value)}
                type="tel"
                className="flex-1"
              />
              {form.phone && (
                <a
                  href={`tel:${form.phone}`}
                  className="inline-flex items-center gap-1 bg-green-600 hover:bg-green-700 text-white text-sm font-medium px-3 rounded-md whitespace-nowrap transition-colors"
                >
                  📞 発信
                </a>
              )}
            </div>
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
            <div className="flex items-center justify-between gap-2">
              <Label>問い合わせフォームURL</Label>
              {!form.contact_form_url && (
                <button
                  type="button"
                  onClick={handleFindContactForm}
                  disabled={findingForm || !form.website}
                  className="text-xs text-violet-700 hover:underline disabled:text-slate-400 disabled:no-underline"
                  title={form.website ? "" : "先にWebサイトを入力してください"}
                >
                  {findingForm ? "探しています...（最大30秒）" : "🔍 サイトから探す"}
                </button>
              )}
            </div>
            <Input
              value={form.contact_form_url ?? ""}
              onChange={(e) => set("contact_form_url", e.target.value)}
              placeholder="https://example.com/contact"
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
              <SelectTrigger>
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">—</SelectItem>
                {PRIMARY_CHANNELS.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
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
          <div className="sm:col-span-2 space-y-1">
            <Label>住所</Label>
            <Input
              value={form.address ?? ""}
              onChange={(e) => set("address", e.target.value)}
            />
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
          <div className="space-y-1">
            <Label>次回アクション</Label>
            <Input
              value={form.next_action_note ?? ""}
              onChange={(e) => set("next_action_note", e.target.value)}
              placeholder="例: フォーム再送・資料送付"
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
            <Label>リスト名</Label>
            <ComboboxInput
              value={form.list_name ?? ""}
              onChange={(v) => { set("list_name", v); addToOptions(v, listNames, setListNames); }}
              options={listNames}
              placeholder="選択または入力"
            />
          </div>

          {/* 特定電子メール法対応 */}
          <div className="sm:col-span-2 lg:col-span-3 border rounded-lg p-4 bg-slate-50 space-y-4">
            <p className="text-sm font-medium text-slate-700">
              送信可否（特定電子メール法）
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label>メールアドレスの取得元</Label>
                <Select
                  value={form.email_source ?? ""}
                  onValueChange={(v) =>
                    setForm((prev) => ({
                      ...prev,
                      email_source: (v || null) as Lead["email_source"],
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="未設定（メール送信不可）" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">未設定</SelectItem>
                    {EMAIL_SOURCES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-1 lg:col-span-2 space-y-1">
                <Label>取得元メモ</Label>
                <Input
                  value={form.email_source_note ?? ""}
                  onChange={(e) => set("email_source_note", e.target.value)}
                  placeholder="例: 2026/11 異業種交流会で名刺交換"
                />
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.ad_refusal ?? false}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, ad_refusal: e.target.checked }))
                  }
                />
                「営業お断り」の表記あり
              </label>
              {form.ad_refusal && hasAdRefusalNote && (
                <div className="sm:col-span-1 lg:col-span-2 space-y-1">
                  <Label>営業お断りの根拠</Label>
                  <Input
                    value={adRefusalNote}
                    onChange={(e) => setAdRefusalNote(e.target.value)}
                    placeholder="例: お問い合わせページに「営業目的のご連絡はご遠慮ください」"
                  />
                </div>
              )}
              <div className="sm:col-span-1 lg:col-span-2 flex items-center gap-3 flex-wrap text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!form.opted_out_at}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        opted_out_at: e.target.checked ? new Date().toISOString() : null,
                      }))
                    }
                  />
                  配信停止の連絡を受けた
                </label>
                {form.opted_out_at && (
                  <span className="text-slate-500">
                    {new Date(form.opted_out_at).toLocaleString("ja-JP")}
                  </span>
                )}
              </div>
            </div>
            <p className="text-xs text-slate-500">
              変更後は「保存」を押してください。配信停止・営業お断りの場合、メール／フォームの送信記録は作成できません。
            </p>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 space-y-1">
            <Label>備考</Label>
            <Textarea
              value={form.notes ?? ""}
              onChange={(e) => set("notes", e.target.value)}
              rows={3}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? "保存中..." : "保存"}
          </Button>
        </div>
      </form>

      {/* アウトリーチ（メール・フォーム） */}
      <div id="outreach-section">
        <OutreachSection
          leadId={initial.id}
          lead={{
            company_name: form.company_name || initial.company_name,
            representative_name: form.representative_name || initial.representative_name,
            industry: form.industry || initial.industry,
            email: form.email || initial.email,
            contact_form_url: form.contact_form_url || initial.contact_form_url,
            website: form.website || initial.website,
            status: form.status ?? initial.status,
            opted_out_at: form.opted_out_at ?? null,
            ad_refusal: form.ad_refusal ?? false,
            email_source: form.email_source ?? null,
          }}
          key={outreachKey}
          initialLogs={outreachLogs}
          staff={staff}
          outreachTemplates={outreachTemplates}
          onStatusChange={(status) => setForm((prev) => ({ ...prev, status }))}
          onAdRefusalDetected={onAdRefusalDetected}
        />
      </div>

      {/* AI下書き */}
      <DraftSection
        leadId={initial.id}
        initialDrafts={drafts}
        initialSentDraftIds={sentDraftIds}
        contactFormUrl={form.contact_form_url || initial.contact_form_url}
        onContactFormFound={(url) => set("contact_form_url", url)}
        onAdRefusalDetected={onAdRefusalDetected}
        blockReasons={getOutreachBlockReasons(
          { opted_out_at: form.opted_out_at ?? null, ad_refusal: form.ad_refusal ?? false },
          "form"
        )}
        onSent={(log) => {
          setOutreachLogs((prev) => [log, ...prev]);
          setOutreachKey((k) => k + 1);
          setForm((prev) => ({ ...prev, status: OUTREACH_STATUS_BY_CHANNEL[log.channel] }));
        }}
      />

      {/* 通話履歴 */}
      <div className="bg-white border rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-700">
            通話履歴
            <span className="ml-2 text-sm text-slate-400 font-normal">
              ({callLogs.length} 件)
            </span>
          </h2>
          <Button
            size="sm"
            onClick={() => { setEditingCallLog(undefined); setShowCallLogDialog(true); }}
          >
            + 追加
          </Button>
        </div>
        <Separator />

        <CallRecordingPanel
          leadId={initial.id}
          staffName={form.assigned_to || staff[0]}
          onSaved={(log) => setCallLogs((prev) => [log, ...prev])}
        />

        {callLogs.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">
            通話履歴がありません
          </p>
        ) : (
          <div className="space-y-2">
            {callLogs.map((cl) => (
              <div key={cl.id} className="border rounded-lg p-4 hover:bg-slate-50 space-y-2">
                {/* 1行目：日時・担当者・結果・操作 */}
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 flex-wrap text-sm">
                    <span className="font-medium">{formatDate(cl.occurred_at)}</span>
                    {(cl.start_time || cl.end_time) && (
                      <span className="text-slate-500">
                        {cl.start_time?.slice(0, 5) ?? ""}
                        {cl.end_time ? ` 〜 ${cl.end_time.slice(0, 5)}` : ""}
                      </span>
                    )}
                    {cl.duration_minutes != null && (
                      <span className="text-slate-400 text-xs">{cl.duration_minutes}分</span>
                    )}
                    {cl.staff_name && (
                      <span className="bg-slate-100 text-slate-600 text-xs px-2 py-0.5 rounded">
                        {cl.staff_name}
                      </span>
                    )}
                    {cl.category && (
                      <span className="text-slate-500 text-xs">[{cl.category}]</span>
                    )}
                    {cl.rep_hit && (
                      <Badge
                        variant="outline"
                        className="bg-amber-100 text-amber-800 border-amber-300 text-xs font-medium"
                      >
                        代表HIT
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <label
                      className={`flex items-center gap-1.5 text-xs cursor-pointer select-none rounded px-2 py-1 border transition-colors ${
                        cl.rep_hit
                          ? "bg-amber-100 border-amber-300 text-amber-900 font-medium"
                          : "bg-slate-50 border-slate-200 text-slate-500 hover:border-amber-200 hover:text-amber-700"
                      } ${togglingRepHitId === cl.id ? "opacity-60 pointer-events-none" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={cl.rep_hit ?? false}
                        disabled={togglingRepHitId === cl.id}
                        onChange={(e) => toggleRepHit(cl, e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                      />
                      代表HIT
                    </label>
                    <InlineResultSelect
                      callLogId={cl.id}
                      leadId={initial.id}
                      value={cl.result}
                      options={callResultOptions}
                      onChange={(v) =>
                        setCallLogs((prev) =>
                          prev.map((c) => c.id === cl.id ? { ...c, result: v } : c)
                        )
                      }
                    />
                    <button
                      onClick={() => { setEditingCallLog(cl); setShowCallLogDialog(true); }}
                      className="text-xs text-blue-600 hover:underline"
                    >
                      編集
                    </button>
                    <button
                      onClick={() => setDeleteCallLogTarget(cl)}
                      className="text-xs text-red-500 hover:underline"
                    >
                      削除
                    </button>
                  </div>
                </div>
                <CallLogRecordingBlock log={cl} />
                {/* メモ：全文表示 */}
                {cl.memo && (
                  <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed border-t pt-2">
                    {cl.memo}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 通話履歴追加・編集ダイアログ */}
      <CallLogFormDialog
        open={showCallLogDialog}
        onClose={() => { setShowCallLogDialog(false); setEditingCallLog(undefined); }}
        onSuccess={() => {
          setShowCallLogDialog(false);
          setEditingCallLog(undefined);
          router.refresh();
        }}
        leadId={initial.id}
        callLog={editingCallLog}
        callResultOptions={callResultOptions}
        staff={staff}
      />

      {/* 通話履歴削除確認 */}
      <AlertDialog
        open={!!deleteCallLogTarget}
        onOpenChange={(o) => !o && setDeleteCallLogTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>通話履歴の削除</AlertDialogTitle>
            <AlertDialogDescription>
              この通話履歴を削除します。この操作は取り消せません。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingCallLog}>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCallLog}
              disabled={deletingCallLog}
              className="bg-red-600 hover:bg-red-700"
            >
              {deletingCallLog ? "削除中..." : "削除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 商談記録: 商談中・成約・失注 で表示 */}
      {["商談中", "成約", "失注"].includes(form.status ?? initial.status) && (
        <NegotiationSection
          leadId={initial.id}
          initialLogs={negotiationLogs}
          staff={staff}
        />
      )}

      {/* 契約管理: 成約 のみ表示 */}
      {(form.status ?? initial.status) === "成約" && (
        <ContractSection
          leadId={initial.id}
          initialLogs={contractLogs}
          staff={staff}
        />
      )}
    </div>
  );
}
