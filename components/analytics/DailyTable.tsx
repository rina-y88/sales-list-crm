"use client";

import { useState } from "react";
import { toast } from "sonner";
import { deleteDailyStat } from "@/actions/analytics";
import type { DailyStat } from "@/types/analytics";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Props {
  rows: DailyStat[];
  onDeleted: (id: string) => void;
  onEdit: (stat: DailyStat) => void;
}

export function DailyTable({ rows, onDeleted, onEdit }: Props) {
  const [deleteTarget, setDeleteTarget] = useState<DailyStat | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDailyStat(deleteTarget.id);
      onDeleted(deleteTarget.id);
      toast.success("削除しました");
    } catch {
      toast.error("削除に失敗しました");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  if (rows.length === 0) {
    return (
      <div className="bg-white border rounded-lg p-8 text-center text-sm text-slate-400">
        データがありません
      </div>
    );
  }

  return (
    <>
      <div className="bg-white border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50">
              <TableHead className="whitespace-nowrap">日付</TableHead>
              <TableHead className="whitespace-nowrap">担当者</TableHead>
              <TableHead className="text-right whitespace-nowrap">コール</TableHead>
              <TableHead className="text-right whitespace-nowrap">対話</TableHead>
              <TableHead className="text-right whitespace-nowrap">HIT</TableHead>
              <TableHead className="text-right whitespace-nowrap">CL</TableHead>
              <TableHead className="text-right whitespace-nowrap">アポ</TableHead>
              <TableHead className="text-right whitespace-nowrap">採用</TableHead>
              <TableHead className="text-right whitespace-nowrap">完了リスト</TableHead>
              <TableHead className="w-16"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className="hover:bg-slate-50">
                <TableCell className="whitespace-nowrap text-sm">{row.date}</TableCell>
                <TableCell className="text-sm">{row.staff_name}</TableCell>
                <TableCell className="text-right text-sm font-medium">{row.calls.toLocaleString()}</TableCell>
                <TableCell className="text-right text-sm">{row.conversations.toLocaleString()}</TableCell>
                <TableCell className="text-right text-sm">{row.hits.toLocaleString()}</TableCell>
                <TableCell className="text-right text-sm">{row.closings.toLocaleString()}</TableCell>
                <TableCell className="text-right text-sm font-bold text-blue-700">{row.appointments.toLocaleString()}</TableCell>
                <TableCell className="text-right text-sm">{row.adoptions.toLocaleString()}</TableCell>
                <TableCell className="text-right text-sm text-slate-400">
                  {row.completed_lists ?? "—"}
                </TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onEdit(row)}
                      className="text-xs text-blue-500 hover:underline"
                    >
                      編集
                    </button>
                    <button
                      onClick={() => setDeleteTarget(row)}
                      className="text-xs text-red-400 hover:underline"
                    >
                      削除
                    </button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>削除の確認</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.date}（{deleteTarget?.staff_name}）のデータを削除します。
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
    </>
  );
}
