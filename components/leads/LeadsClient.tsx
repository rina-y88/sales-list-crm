"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { deleteLead } from "@/actions/leads";
import { deduplicateLeads } from "@/actions/dedupe";
import type { Lead } from "@/types/database";
import { PREFECTURES, LEAD_STATUSES, HEAT_RANKS } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import { LeadFormDialog } from "./LeadFormDialog";
import { CsvImportDialog } from "./CsvImportDialog";
import { ComplianceBadges } from "./ComplianceBadges";
import { QuickSearchButtons } from "./QuickSearchButtons";
import { BulkDraftPanel } from "./BulkDraftPanel";
import { BulkFormFinderPanel } from "./BulkFormFinderPanel";
import { BULK_DRAFT_LIMIT } from "@/lib/constants";

const STATUS_COLORS: Record<string, string> = {
  未対応: "bg-slate-100 text-slate-700",
  アプローチ中: "bg-blue-100 text-blue-700",
  商談中: "bg-yellow-100 text-yellow-700",
  成約: "bg-green-100 text-green-700",
  失注: "bg-red-100 text-red-700",
  対象外: "bg-gray-100 text-gray-500",
};

interface Props {
  leads: Lead[];
  total: number;
  page: number;
  perPage: number;
  searchParams: Record<string, string | undefined>;
  industries: string[];
  staff: string[];
  listNames: string[];
  statusOptions?: { id: string; label: string }[];
}

export function LeadsClient({ leads, total, page, perPage, searchParams, industries: initialIndustries, staff, listNames: initialListNames, statusOptions = LEAD_STATUSES.map((l) => ({ id: l, label: l })) }: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [companyName, setCompanyName] = useState(searchParams.company_name ?? "");
  const [phone, setPhone] = useState(searchParams.phone ?? "");
  const [prefecture, setPrefecture] = useState(searchParams.prefecture ?? "");
  const [status, setStatus] = useState(searchParams.status ?? "");
  const [industry, setIndustry] = useState(searchParams.industry ?? "");
  const [listName, setListName] = useState(searchParams.list_name ?? "");
  const [showArchived, setShowArchived] = useState(searchParams.show_archived === "1");
  const [sortBy, setSortBy] = useState(searchParams.sort_by ?? "customer_no");
  const [sortOrder, setSortOrder] = useState(searchParams.sort_order ?? "asc");

  const [industries, setIndustries] = useState<string[]>(initialIndustries);
  const [listNames, setListNames] = useState<string[]>(initialListNames);

  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  // まとめてAI下書き用の選択（最大 BULK_DRAFT_LIMIT 件）
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [bulkTargets, setBulkTargets] = useState<{ id: string; name: string }[] | null>(null);
  const [formFinderTargets, setFormFinderTargets] = useState<{ id: string; name: string }[] | null>(
    null
  );

  function toggleSelect(lead: Lead, checked: boolean) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (checked) {
        if (next.size >= BULK_DRAFT_LIMIT) {
          toast.error(`まとめて作れるのは${BULK_DRAFT_LIMIT}件までです`);
          return prev;
        }
        next.set(lead.id, lead.company_name);
      } else {
        next.delete(lead.id);
      }
      return next;
    });
  }

  function toggleSelectPage(checked: boolean) {
    setSelected((prev) => {
      const next = new Map(prev);
      for (const lead of leads) {
        if (!checked) next.delete(lead.id);
        else if (next.size < BULK_DRAFT_LIMIT) next.set(lead.id, lead.company_name);
      }
      if (checked && leads.some((l) => !next.has(l.id))) {
        toast.message(`${BULK_DRAFT_LIMIT}件までを選択しました`);
      }
      return next;
    });
  }
  const [deleting, setDeleting] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);

  function addToOptions(
    value: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) {
    if (value && !list.includes(value)) {
      setter((prev) => [...prev, value].sort((a, b) => a.localeCompare(b, "ja")));
    }
  }

  const [deduping, setDeduping] = useState(false);

  async function handleDedupe() {
    setDeduping(true);
    try {
      const { deleted, movedCallLogs } = await deduplicateLeads();
      if (deleted === 0) {
        toast.info("重複は見つかりませんでした");
      } else {
        toast.success(
          `重複 ${deleted} 件を統合しました${movedCallLogs > 0 ? `（通話履歴 ${movedCallLogs} 件を移動）` : ""}`
        );
        router.refresh();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "統合に失敗しました");
    } finally {
      setDeduping(false);
    }
  }

  const totalPages = Math.ceil(total / perPage);

  function buildSearchQuery(overrides: Record<string, string | number | undefined> = {}) {
    const merged = {
      company_name: companyName || undefined,
      phone: phone || undefined,
      prefecture: prefecture || undefined,
      status: status || undefined,
      industry: industry || undefined,
      list_name: listName || undefined,
      show_archived: showArchived ? "1" : undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
      ...overrides,
    };
    const params = new URLSearchParams();
    Object.entries(merged).forEach(([k, v]) => {
      if (v !== undefined && v !== "") params.set(k, String(v));
    });
    return params.toString();
  }

  function buildUrl(overrides: Record<string, string | number | undefined>) {
    const params = new URLSearchParams();
    const merged = {
      company_name: companyName || undefined,
      phone: phone || undefined,
      prefecture: prefecture || undefined,
      status: status || undefined,
      industry: industry || undefined,
      list_name: listName || undefined,
      show_archived: showArchived ? "1" : undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
      page: String(page),
      ...overrides,
    };
    Object.entries(merged).forEach(([k, v]) => {
      if (v !== undefined && v !== "") params.set(k, String(v));
    });
    return `/leads?${params.toString()}`;
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    router.push(buildUrl({ page: 1 }));
  }

  function handleSort(col: string) {
    const newOrder = sortBy === col && sortOrder === "asc" ? "desc" : "asc";
    setSortBy(col);
    setSortOrder(newOrder);
    startTransition(() => {
      router.push(buildUrl({ sort_by: col, sort_order: newOrder, page: 1 }));
    });
  }

  function SortIndicator({ col }: { col: string }) {
    if (sortBy !== col) return <span className="text-slate-300 ml-1">↕</span>;
    return <span className="text-slate-600 ml-1">{sortOrder === "asc" ? "↑" : "↓"}</span>;
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteLead(deleteTarget.id);
      toast.success("削除しました");
      router.refresh();
    } catch {
      toast.error("削除に失敗しました");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  function handleReset() {
    setCompanyName("");
    setPhone("");
    setPrefecture("");
    setStatus("");
    setIndustry("");
    setListName("");
    setShowArchived(false);
    router.push("/leads");
  }

  return (
    <div className="space-y-4">
      {/* ヘッダー */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-xl font-semibold">リード一覧</h1>
          {listName && (
            <Badge variant="secondary" className="font-normal">
              リスト: {listName}
              <button
                type="button"
                className="ml-2 text-slate-400 hover:text-slate-600"
                onClick={() => {
                  setListName("");
                  router.push(buildUrl({ list_name: undefined, page: 1 }));
                }}
              >
                ×
              </button>
            </Badge>
          )}
        </div>
        <div className="flex gap-2">
          {selected.size > 0 && (
            <>
              <Button
                size="sm"
                className="bg-amber-500 hover:bg-amber-600 text-white"
                onClick={() =>
                  setBulkTargets([...selected].map(([id, name]) => ({ id, name })))
                }
              >
                ✨ AI下書きをまとめて作る（{selected.size}件）
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-violet-700 border-violet-200 hover:bg-violet-50"
                disabled={!!bulkTargets || !!formFinderTargets}
                onClick={() =>
                  setFormFinderTargets([...selected].map(([id, name]) => ({ id, name })))
                }
              >
                🔍 フォームURL・営業お断りを確認（{selected.size}件）
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Map())}>
                選択解除
              </Button>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleDedupe}
            disabled={deduping}
            className="text-orange-600 border-orange-200 hover:bg-orange-50"
          >
            {deduping ? "統合中..." : "重複統合"}
          </Button>
          <Button
            variant={showArchived ? "default" : "outline"}
            size="sm"
            onClick={() => {
              const next = !showArchived;
              setShowArchived(next);
              router.push(buildUrl({ show_archived: next ? "1" : undefined, page: 1 }));
            }}
            className={showArchived ? "" : "text-slate-500"}
          >
            🗄 対象外{showArchived ? "を隠す" : "を表示"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowImportDialog(true)}>
            CSVインポート
          </Button>
          <Button size="sm" onClick={() => setShowCreateDialog(true)}>
            + 新規追加
          </Button>
        </div>
      </div>

      {/* 検索フォーム */}
      <form
        onSubmit={handleSearch}
        className="bg-white border rounded-lg p-4 flex flex-wrap gap-3 items-end"
      >
        <div className="flex flex-col gap-1 min-w-[180px]">
          <label className="text-xs text-slate-500">会社名</label>
          <Input
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="部分一致"
            className="h-8"
          />
        </div>
        <div className="flex flex-col gap-1 min-w-[140px]">
          <label className="text-xs text-slate-500">電話番号</label>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="部分一致"
            className="h-8"
          />
        </div>
        <div className="flex flex-col gap-1 min-w-[130px]">
          <label className="text-xs text-slate-500">都道府県</label>
          <Select value={prefecture} onValueChange={(v) => setPrefecture(v ?? "")}>
            <SelectTrigger className="h-8">
              <SelectValue placeholder="すべて" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">すべて</SelectItem>
              {PREFECTURES.map((p) => (
                <SelectItem key={p} value={p}>{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1 min-w-[120px]">
          <label className="text-xs text-slate-500">ステータス</label>
          <Select value={status} onValueChange={(v) => setStatus(v ?? "")}>
            <SelectTrigger className="h-8">
              <SelectValue placeholder="すべて" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">すべて</SelectItem>
              {statusOptions.map((s) => (
                <SelectItem key={s.id} value={s.label}>{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1 min-w-[140px]">
          <label className="text-xs text-slate-500">業種</label>
          <Select value={industry} onValueChange={(v) => setIndustry(v ?? "")}>
            <SelectTrigger className="h-8">
              <SelectValue placeholder="すべて" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">すべて</SelectItem>
              {industries.map((ind) => (
                <SelectItem key={ind} value={ind}>{ind}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1 min-w-[160px]">
          <label className="text-xs text-slate-500">リスト名</label>
          <Select value={listName} onValueChange={(v) => setListName(v ?? "")}>
            <SelectTrigger className="h-8">
              <SelectValue placeholder="すべて" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">すべて</SelectItem>
              {listNames.map((name) => (
                <SelectItem key={name} value={name}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="h-8">検索</Button>
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={handleReset}>
            リセット
          </Button>
        </div>
      </form>

      {/* 件数 */}
      <div className="text-sm text-slate-500">
        {total} 件中 {(page - 1) * perPage + 1}〜{Math.min(page * perPage, total)} 件を表示
      </div>

      {formFinderTargets && (
        <BulkFormFinderPanel
          targets={formFinderTargets}
          onClose={() => {
            setFormFinderTargets(null);
            setSelected(new Map());
            router.refresh();
          }}
        />
      )}

      {bulkTargets && (
        <BulkDraftPanel
          targets={bulkTargets}
          onClose={() => {
            setBulkTargets(null);
            setSelected(new Map());
          }}
        />
      )}

      {/* テーブル */}
      <div className="bg-white border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50">
              <TableHead className="w-8">
                <input
                  type="checkbox"
                  aria-label="このページをすべて選択"
                  checked={leads.length > 0 && leads.every((l) => selected.has(l.id))}
                  onChange={(e) => toggleSelectPage(e.target.checked)}
                />
              </TableHead>
              <TableHead className="whitespace-nowrap text-slate-500 w-20">顧客番号</TableHead>
              <TableHead
                className="cursor-pointer select-none whitespace-nowrap w-16"
                onClick={() => handleSort("heat_rank")}
              >
                熱量 <SortIndicator col="heat_rank" />
              </TableHead>
              <TableHead
                className="cursor-pointer select-none whitespace-nowrap"
                onClick={() => handleSort("company_name")}
              >
                会社名 <SortIndicator col="company_name" />
              </TableHead>
              <TableHead className="whitespace-nowrap">代表者名</TableHead>
              <TableHead
                className="cursor-pointer select-none whitespace-nowrap"
                onClick={() => handleSort("prefecture")}
              >
                都道府県 <SortIndicator col="prefecture" />
              </TableHead>
              <TableHead className="whitespace-nowrap">電話番号</TableHead>
              <TableHead
                className="cursor-pointer select-none whitespace-nowrap"
                onClick={() => handleSort("status")}
              >
                ステータス <SortIndicator col="status" />
              </TableHead>
              <TableHead className="whitespace-nowrap">リスト名</TableHead>
              <TableHead
                className="cursor-pointer select-none whitespace-nowrap"
                onClick={() => handleSort("recall_date")}
              >
                再コール日 <SortIndicator col="recall_date" />
              </TableHead>
              <TableHead
                className="cursor-pointer select-none whitespace-nowrap"
                onClick={() => handleSort("updated_at")}
              >
                更新日時 <SortIndicator col="updated_at" />
              </TableHead>
              <TableHead className="w-20"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.length === 0 ? (
              <TableRow>
                <TableCell colSpan={12} className="text-center text-slate-400 py-12">
                  データがありません
                </TableCell>
              </TableRow>
            ) : (
              leads.map((lead) => (
                <TableRow
                  key={lead.id}
                  className={`hover:bg-slate-50 ${lead.status === "対象外" ? "opacity-50" : ""}`}
                >
                  <TableCell>
                    <input
                      type="checkbox"
                      aria-label={`${lead.company_name}を選択`}
                      checked={selected.has(lead.id)}
                      onChange={(e) => toggleSelect(lead, e.target.checked)}
                    />
                  </TableCell>
                  <TableCell className="text-xs font-mono text-slate-400 whitespace-nowrap">
                    {lead.customer_no != null ? `#${String(lead.customer_no).padStart(5, "0")}` : "—"}
                  </TableCell>
                  <TableCell className="text-center">
                    {lead.heat_rank ? (
                      <span className={`text-xs font-bold px-2 py-0.5 rounded ${HEAT_RANKS.find(r => r.value === lead.heat_rank)?.color ?? ""}`}>
                        {lead.heat_rank}
                      </span>
                    ) : (
                      <span className="text-slate-200">—</span>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/leads/${lead.id}?${buildSearchQuery()}`}
                        className="text-blue-600 hover:underline"
                      >
                        {lead.company_name}
                      </Link>
                      <ComplianceBadges lead={lead} size="sm" />
                      <QuickSearchButtons
                        companyName={lead.company_name}
                        address={lead.address}
                        size="sm"
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-slate-600">{lead.representative_name ?? "—"}</TableCell>
                  <TableCell className="text-slate-600">{lead.prefecture ?? "—"}</TableCell>
                  <TableCell className="text-slate-600 whitespace-nowrap">
                    {lead.phone ? (
                      <a href={`tel:${lead.phone}`} className="hover:text-blue-600 hover:underline">
                        {lead.phone}
                      </a>
                    ) : "—"}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-block text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[lead.status] ?? "bg-slate-100"}`}
                    >
                      {lead.status}
                    </span>
                  </TableCell>
                  <TableCell className="text-slate-600">{lead.list_name ?? "—"}</TableCell>
                  <TableCell className="text-slate-600 whitespace-nowrap">
                    {lead.recall_date ?? "—"}
                  </TableCell>
                  <TableCell className="text-slate-500 text-sm whitespace-nowrap">
                    {new Date(lead.updated_at).toLocaleDateString("ja-JP")}
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => setDeleteTarget(lead)}
                      className="text-xs text-red-500 hover:text-red-700 hover:underline"
                    >
                      削除
                    </button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* ページネーション */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => router.push(buildUrl({ page: page - 1 }))}
          >
            前へ
          </Button>
          {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
            let p: number;
            if (totalPages <= 7) {
              p = i + 1;
            } else if (page <= 4) {
              p = i + 1;
            } else if (page >= totalPages - 3) {
              p = totalPages - 6 + i;
            } else {
              p = page - 3 + i;
            }
            return (
              <Button
                key={p}
                variant={p === page ? "default" : "outline"}
                size="sm"
                onClick={() => router.push(buildUrl({ page: p }))}
              >
                {p}
              </Button>
            );
          })}
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => router.push(buildUrl({ page: page + 1 }))}
          >
            次へ
          </Button>
        </div>
      )}

      {/* CSVインポートダイアログ */}
      <CsvImportDialog
        open={showImportDialog}
        onClose={() => setShowImportDialog(false)}
      />

      {/* 新規作成ダイアログ */}
      <LeadFormDialog
        open={showCreateDialog}
        onClose={() => setShowCreateDialog(false)}
        onSuccess={() => {
          setShowCreateDialog(false);
          router.refresh();
        }}
        staff={staff}
        industries={industries}
        listNames={listNames}
        statusOptions={statusOptions}
        onNewIndustry={(v) => addToOptions(v, industries, setIndustries)}
        onNewListName={(v) => addToOptions(v, listNames, setListNames)}
      />

      {/* 削除確認ダイアログ */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>削除の確認</AlertDialogTitle>
            <AlertDialogDescription>
              「{deleteTarget?.company_name}」を削除します。関連する通話履歴もすべて削除されます。この操作は取り消せません。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting ? "削除中..." : "削除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
