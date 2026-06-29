"use client";

import Link from "next/link";
import type { ImportLog } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function sourceLabel(type: ImportLog["source_type"]) {
  return type === "octoparse" ? "Octoparse" : "通常CSV";
}

interface Props {
  logs: ImportLog[];
}

export function ImportHistoryClient({ logs }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold">インポート履歴</h1>
          <p className="text-sm text-slate-500 mt-1">
            CSV インポートの日時・件数・スコア内訳を記録しています
          </p>
        </div>
        <Link href="/leads">
          <Button variant="outline" size="sm">リード一覧へ</Button>
        </Link>
      </div>

      {logs.length === 0 ? (
        <div className="bg-white border rounded-lg p-12 text-center text-slate-400">
          まだインポート履歴がありません。
          <br />
          <span className="text-sm">
            ※ この機能追加以降のインポートから記録されます。Supabase で{" "}
            <code className="text-xs bg-slate-100 px-1 rounded">011_import_logs.sql</code>{" "}
            を実行してください。
          </span>
        </div>
      ) : (
        <div className="bg-white border rounded-lg overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead className="whitespace-nowrap">日時</TableHead>
                <TableHead className="whitespace-nowrap">種別</TableHead>
                <TableHead className="whitespace-nowrap">ファイル名</TableHead>
                <TableHead className="text-right whitespace-nowrap">読込</TableHead>
                <TableHead className="text-right whitespace-nowrap">CSV重複</TableHead>
                <TableHead className="text-right whitespace-nowrap">DB重複</TableHead>
                <TableHead className="text-right whitespace-nowrap">登録</TableHead>
                <TableHead className="whitespace-nowrap">A / B / C（登録）</TableHead>
                <TableHead className="whitespace-nowrap">リスト名</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => (
                <TableRow key={log.id} className="align-top">
                  <TableCell className="text-sm whitespace-nowrap">
                    {formatDateTime(log.created_at)}
                  </TableCell>
                  <TableCell className="text-sm">{sourceLabel(log.source_type)}</TableCell>
                  <TableCell className="text-sm max-w-[180px] truncate" title={log.file_name ?? ""}>
                    {log.file_name ?? "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{log.total_raw.toLocaleString()}</TableCell>
                  <TableCell className="text-right tabular-nums text-orange-600">
                    {log.csv_dupes.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-orange-600">
                    {log.db_dupes.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-medium text-emerald-700">
                    {log.inserted.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {log.source_type === "octoparse" ? (
                      <span>
                        <span className="text-red-600 font-medium">{log.rank_a_inserted}</span>
                        {" / "}
                        <span className="text-orange-600 font-medium">{log.rank_b_inserted}</span>
                        {" / "}
                        <span className="text-slate-600 font-medium">{log.rank_c_inserted}</span>
                        <span className="text-xs text-slate-400 block mt-0.5">
                          処理時 A{log.rank_a} B{log.rank_b} C{log.rank_c}
                        </span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 max-w-[220px]">
                    {log.list_names.length > 0 ? (
                      <span title={log.list_names.join(", ")}>
                        {log.list_names.slice(0, 3).join("、")}
                        {log.list_names.length > 3 ? ` 他${log.list_names.length - 3}件` : ""}
                      </span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="text-xs text-slate-400 space-y-1">
        <p><strong>読込</strong>: CSV の生データ行数</p>
        <p><strong>CSV重複</strong>: ファイル内で電話番号等が重複していた件数</p>
        <p><strong>DB重複</strong>: 既に CRM に存在していたためスキップした件数</p>
        <p><strong>A / B / C（登録）</strong>: 実際に登録された件数のランク内訳（括弧内はスコアリング後の全件）</p>
      </div>
    </div>
  );
}
