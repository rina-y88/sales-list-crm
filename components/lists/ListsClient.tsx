"use client";

import Link from "next/link";
import type { ListSummary } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface Props {
  lists: ListSummary[];
}

export function ListsClient({ lists }: Props) {
  const totalLeads = lists.reduce((sum, l) => sum + l.count, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold">リスト一覧</h1>
          <p className="text-sm text-slate-500 mt-1">
            {lists.length} 件のリスト · 合計 {totalLeads.toLocaleString()} 件のリード
          </p>
        </div>
        <Link href="/leads">
          <Button variant="outline" size="sm">リード一覧へ</Button>
        </Link>
      </div>

      <div className="bg-white border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50">
              <TableHead>リスト名</TableHead>
              <TableHead className="text-right w-28">件数</TableHead>
              <TableHead className="w-36">最終更新</TableHead>
              <TableHead className="w-24"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lists.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-slate-400 py-12">
                  リストがありません。CSVインポートまたはリード登録時にリスト名を設定してください。
                </TableCell>
              </TableRow>
            ) : (
              lists.map((list) => (
                <TableRow key={list.list_name} className="hover:bg-slate-50">
                  <TableCell className="font-medium">{list.list_name}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {list.count.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-slate-500 text-sm whitespace-nowrap">
                    {new Date(list.latest_updated).toLocaleDateString("ja-JP")}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/leads?list_name=${encodeURIComponent(list.list_name)}`}
                    >
                      <Button variant="outline" size="sm">表示</Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
