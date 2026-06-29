"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { importOctoparseCsv, importStandardCsvWithLog, type ImportResult, type ImportRow } from "@/actions/import";
import { parseCsv, csvHeaders } from "@/lib/csv-parse";
import { isOctoparseGbpCsv, parseOctoparseRows, dedupeOctoparseRows, defaultListNameFromFileName } from "@/lib/lead-scoring";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

function formatImportToast(result: ImportResult, isOctoparse: boolean) {
  const parts = [`${result.inserted.toLocaleString()} 件登録`];
  if (result.batchDupes > 0) parts.push(`CSV重複 ${result.batchDupes.toLocaleString()}`);
  if (result.dbDupes > 0) parts.push(`DB重複 ${result.dbDupes.toLocaleString()}`);
  if (isOctoparse) {
    parts.push(`A${result.rankAInserted}/B${result.rankBInserted}/C${result.rankCInserted}`);
  }
  return parts.join(" · ");
}

// CSV ヘッダー → DB カラムのマッピング（日本語・英語どちらでも受け付ける）
const COLUMN_MAP: Record<string, keyof ImportRow> = {
  会社名: "company_name",
  company_name: "company_name",
  business_name: "company_name",
  タイトル: "company_name",
  代表者名: "representative_name",
  representative_name: "representative_name",
  役職: "position",
  position: "position",
  電話番号: "phone",
  phone: "phone",
  メール: "email",
  email: "email",
  Webサイト: "website",
  website: "website",
  問い合わせフォームURL: "contact_form_url",
  contact_form_url: "contact_form_url",
  GoogleマップURL: "google_maps_url",
  google_maps_url: "google_maps_url",
  URL: "google_maps_url",
  Instagram: "instagram_url",
  instagram_url: "instagram_url",
  主な営業チャネル: "primary_channel",
  primary_channel: "primary_channel",
  次回アクション日: "next_action_date",
  next_action_date: "next_action_date",
  次回アクション: "next_action_note",
  next_action_note: "next_action_note",
  都道府県: "prefecture",
  prefecture: "prefecture",
  住所: "address",
  address: "address",
  業種: "industry",
  industry: "industry",
  category: "industry",
  ステータス: "status",
  status: "status",
  再コール日: "recall_date",
  recall_date: "recall_date",
  再コール時刻: "recall_time",
  recall_time: "recall_time",
  リスト名: "list_name",
  list_name: "list_name",
  担当者: "assigned_to",
  assigned_to: "assigned_to",
  備考: "notes",
  notes: "notes",
};

// Octoparse スコアリング出力 → 備考欄にまとめる列
const SCORING_NOTE_FIELDS: Record<string, string> = {
  rank: "ランク",
  score: "スコア",
  issues: "課題",
  proposal_angle: "提案軸",
  next_action: "次アクション",
};

const TEMPLATE_HEADERS = [
  "会社名", "代表者名", "役職", "電話番号", "メール",
  "Webサイト", "都道府県", "住所", "業種", "ステータス",
  "再コール日", "再コール時刻", "リスト名", "担当者", "備考",
];

const TEMPLATE_EXAMPLE = [
  "株式会社サンプル", "山田太郎", "営業部長", "03-1234-5678",
  "yamada@example.com", "https://example.com", "東京都",
  "東京都千代田区1-1-1", "IT・通信", "未対応",
  "2026-05-10", "14:00", "2026年春リスト", "田中", "",
];

function downloadTemplateCsv() {
  const bom = "\uFEFF";
  const rows = [TEMPLATE_HEADERS.join(","), TEMPLATE_EXAMPLE.join(",")];
  const blob = new Blob([bom + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "leads_template.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface OctoparsePreview {
  total: number;
  afterDedupe: number;
  removedDupes: number;
  listName: string;
  sampleNames: string[];
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CsvImportDialog({ open, onClose }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportRow[]>([]);
  const [octoparsePreview, setOctoparsePreview] = useState<OctoparsePreview | null>(null);
  const [csvText, setCsvText] = useState<string | null>(null);
  const [isOctoparse, setIsOctoparse] = useState(false);
  const [fetchSites, setFetchSites] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  function resetState() {
    setPreview([]);
    setOctoparsePreview(null);
    setCsvText(null);
    setIsOctoparse(false);
    setFetchSites(false);
    setParseError(null);
    setFileName(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setParseError(null);
    setPreview([]);
    setOctoparsePreview(null);
    setIsOctoparse(false);
    setCsvText(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        setCsvText(text);
        const rows = parseCsv(text);
        if (rows.length < 2) {
          setParseError("データが1行もありません。");
          return;
        }

        const rawHeaders = csvHeaders(rows);

        // Octoparse（Googleマップ）形式
        if (isOctoparseGbpCsv(rawHeaders)) {
          const rawRows = parseOctoparseRows(rawHeaders, rows.slice(1));
          if (rawRows.length === 0) {
            setParseError("有効なデータ行がありません。");
            return;
          }
          const { unique, removed } = dedupeOctoparseRows(rawRows);
          const listName =
            unique.find((r) => r.search_keyword)?.search_keyword ||
            defaultListNameFromFileName(file.name);

          setIsOctoparse(true);
          setOctoparsePreview({
            total: rawRows.length,
            afterDedupe: unique.length,
            removedDupes: removed,
            listName,
            sampleNames: unique.slice(0, 5).map((r) => r.business_name),
          });
          return;
        }

        // 通常の CRM テンプレート形式
        const colIndices: Partial<Record<keyof ImportRow, number>> = {};
        rawHeaders.forEach((h, i) => {
          const col = COLUMN_MAP[h];
          if (col) colIndices[col] = i;
        });

        if (colIndices.company_name === undefined) {
          setParseError(
            "「会社名」または Octoparse の「タイトル」列が見つかりません。"
          );
          return;
        }

        const parsed: ImportRow[] = [];
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          const companyName = row[colIndices.company_name!]?.trim();
          if (!companyName) continue;

          const get = (key: keyof ImportRow) => {
            const idx = colIndices[key];
            return idx !== undefined ? (row[idx]?.trim() || null) : null;
          };

          const noteParts: string[] = [];
          const baseNotes = get("notes");
          if (baseNotes) noteParts.push(baseNotes);
          rawHeaders.forEach((header, idx) => {
            const label = SCORING_NOTE_FIELDS[header];
            const value = row[idx]?.trim();
            if (label && value) noteParts.push(`${label}: ${value}`);
          });

          parsed.push({
            company_name: companyName,
            representative_name: get("representative_name"),
            position: get("position"),
            phone: get("phone"),
            email: get("email"),
            website: get("website") === "HPなし" ? null : get("website"),
            contact_form_url: get("contact_form_url"),
            google_maps_url: get("google_maps_url"),
            instagram_url: get("instagram_url"),
            prefecture: get("prefecture"),
            address: get("address"),
            industry: get("industry"),
            status: (get("status") as ImportRow["status"]) ?? "未対応",
            heat_rank: get("heat_rank") as ImportRow["heat_rank"],
            primary_channel: get("primary_channel"),
            recall_date: get("recall_date"),
            recall_time: get("recall_time"),
            next_action_date: get("next_action_date"),
            next_action_note: get("next_action_note"),
            list_name: get("list_name"),
            assigned_to: get("assigned_to"),
            notes: noteParts.length > 0 ? noteParts.join("\n") : null,
          });
        }

        if (parsed.length === 0) {
          setParseError("有効なデータ行がありません。");
          return;
        }
        setPreview(parsed);
      } catch {
        setParseError("CSVの読み込みに失敗しました。");
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  async function handleImport() {
    if (isOctoparse) {
      if (!csvText || !fileName) return;
      setImporting(true);
      try {
        const result = await importOctoparseCsv(csvText, fileName, { fetchSites });
        toast.success(formatImportToast(result, true), {
          description: "詳細は「インポート履歴」で確認できます",
          action: { label: "履歴を見る", onClick: () => router.push("/imports") },
        });
        onClose();
        resetState();
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "インポートに失敗しました");
      } finally {
        setImporting(false);
      }
      return;
    }

    if (preview.length === 0) return;
    setImporting(true);
    try {
      const result = await importStandardCsvWithLog(preview, fileName ?? "import.csv");
      if (result.inserted > 0 && result.skipped > 0) {
        toast.success(formatImportToast(result, false), {
          description: "詳細は「インポート履歴」で確認できます",
          action: { label: "履歴を見る", onClick: () => router.push("/imports") },
        });
      } else if (result.inserted > 0) {
        toast.success(formatImportToast(result, false), {
          action: { label: "履歴を見る", onClick: () => router.push("/imports") },
        });
      } else {
        toast.info(`全 ${result.skipped.toLocaleString()} 件が重複のためスキップされました`, {
          action: { label: "履歴を見る", onClick: () => router.push("/imports") },
        });
      }
      onClose();
      resetState();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "インポートに失敗しました");
    } finally {
      setImporting(false);
    }
  }

  function handleClose() {
    resetState();
    onClose();
  }

  const importCount = isOctoparse
    ? octoparsePreview?.afterDedupe ?? 0
    : preview.length;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>CSVインポート</DialogTitle>
          <DialogDescription>
            Octoparse の Googleマップ CSV はそのままアップロードできます（自動で重複削除・スコアリング・リスト登録）。
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Octoparse 向け案内 */}
          <div className="bg-emerald-50 border border-emerald-200 rounded p-3 text-sm text-emerald-900">
            <strong>Octoparse 生 CSV 対応</strong>
            <p className="mt-1 text-emerald-800">
              「タイトル」「電話番号」など Googleマップ形式を検出すると、重複整理・100点スコア・A/B/Cランク付けを自動実行して CRM に登録します。
            </p>
          </div>

          {/* テンプレートDL */}
          <div className="bg-blue-50 border border-blue-200 rounded p-3 flex items-center justify-between gap-3">
            <p className="text-sm text-blue-800">
              初めての方はテンプレートをダウンロードして列名を合わせてください。
            </p>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 border-blue-300 text-blue-700"
              onClick={downloadTemplateCsv}
            >
              テンプレートDL
            </Button>
          </div>

          {/* ファイル選択 */}
          <div className="space-y-2">
            <label className="text-sm font-medium">CSVファイルを選択</label>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => inputRef.current?.click()}
              >
                ファイルを選択
              </Button>
              <span className="text-sm text-slate-500">
                {fileName ?? "ファイルが選択されていません"}
              </span>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={handleFile}
            />
          </div>

          {/* エラー */}
          {parseError && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-3">
              {parseError}
            </div>
          )}

          {/* Octoparse プレビュー */}
          {octoparsePreview && (
            <div className="space-y-3">
              <div className="bg-white border rounded-lg p-4 space-y-2 text-sm">
                <p className="font-medium text-slate-800">Googleマップ CSV を検出しました</p>
                <ul className="text-slate-600 space-y-1">
                  <li>読み込み: {octoparsePreview.total.toLocaleString()} 件</li>
                  <li>重複削除後: {octoparsePreview.afterDedupe.toLocaleString()} 件（{octoparsePreview.removedDupes} 件除外）</li>
                  <li>リスト名: <span className="font-medium">{octoparsePreview.listName}</span></li>
                </ul>
                <p className="text-xs text-slate-400">
                  先頭例: {octoparsePreview.sampleNames.join("、")}
                </p>
              </div>
              <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fetchSites}
                  onChange={(e) => setFetchSites(e.target.checked)}
                  className="mt-0.5"
                  disabled={importing}
                />
                <span>
                  サイト分析も実行（最大50件・時間がかかります）
                  <span className="block text-xs text-slate-400 mt-0.5">
                    オフの場合は評価・口コミ数・HP有無だけでスコアリング（大量件数向け）
                  </span>
                </span>
              </label>
            </div>
          )}

          {/* 通常プレビュー */}
          {preview.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">
                プレビュー（{preview.length} 件 / 先頭5件表示）
              </p>
              <div className="overflow-x-auto border rounded text-xs">
                <table className="w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      {["会社名", "代表者名", "電話番号", "都道府県", "ステータス"].map((h) => (
                        <th key={h} className="px-3 py-2 text-left font-medium text-slate-600 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.slice(0, 5).map((row, i) => (
                      <tr key={i} className="border-t">
                        <td className="px-3 py-1.5 whitespace-nowrap">{row.company_name}</td>
                        <td className="px-3 py-1.5 text-slate-500">{row.representative_name ?? "—"}</td>
                        <td className="px-3 py-1.5 text-slate-500">{row.phone ?? "—"}</td>
                        <td className="px-3 py-1.5 text-slate-500">{row.prefecture ?? "—"}</td>
                        <td className="px-3 py-1.5 text-slate-500">{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {preview.length > 5 && (
                <p className="text-xs text-slate-400">…他 {preview.length - 5} 件</p>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="outline" onClick={handleClose} disabled={importing}>
            キャンセル
          </Button>
          <Button
            onClick={handleImport}
            disabled={importCount === 0 || importing}
          >
            {importing
              ? isOctoparse
                ? "スコアリング＆インポート中..."
                : "インポート中..."
              : `${importCount.toLocaleString()} 件をインポート`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
