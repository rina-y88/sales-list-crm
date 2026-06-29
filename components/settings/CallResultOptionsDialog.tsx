"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  getCallResultOptions,
  createCallResultOption,
  updateCallResultOption,
  deleteCallResultOption,
  reorderCallResultOptions,
  type CallResultOption,
} from "@/actions/callResultOptions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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
import { Separator } from "@/components/ui/separator";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CallResultOptionsDialog({ open, onClose }: Props) {
  const [options, setOptions] = useState<CallResultOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<CallResultOption | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  useEffect(() => {
    if (open) fetchOptions();
  }, [open]);

  async function fetchOptions() {
    setLoading(true);
    try {
      setOptions(await getCallResultOptions());
    } finally {
      setLoading(false);
    }
  }

  async function handleAdd() {
    if (!newLabel.trim()) return;
    setAdding(true);
    try {
      await createCallResultOption(newLabel.trim());
      setNewLabel("");
      await fetchOptions();
      toast.success("追加しました");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "追加に失敗しました");
    } finally {
      setAdding(false);
    }
  }

  async function handleUpdate(id: string) {
    if (!editingLabel.trim()) return;
    try {
      await updateCallResultOption(id, editingLabel.trim());
      setEditingId(null);
      await fetchOptions();
      toast.success("更新しました");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "更新に失敗しました");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCallResultOption(deleteTarget.id);
      setDeleteTarget(null);
      await fetchOptions();
      toast.success("削除しました");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "削除に失敗しました");
    } finally {
      setDeleting(false);
    }
  }

  // ドラッグ＆ドロップで並び替え
  function handleDragStart(id: string) {
    setDragId(id);
  }

  function handleDragOver(e: React.DragEvent, overId: string) {
    e.preventDefault();
    if (dragId === null || dragId === overId) return;
    const from = options.findIndex((o) => o.id === dragId);
    const to   = options.findIndex((o) => o.id === overId);
    if (from === -1 || to === -1) return;
    const next = [...options];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOptions(next);
  }

  async function handleDragEnd() {
    setDragId(null);
    try {
      await reorderCallResultOptions(options.map((o) => o.id));
    } catch {
      toast.error("並び替えの保存に失敗しました");
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>通話結果の選択肢を管理</DialogTitle>
            <DialogDescription>
              追加・編集・削除・並び替え（ドラッグ）ができます
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {loading ? (
              <p className="text-sm text-slate-400 text-center py-6">読み込み中...</p>
            ) : options.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">選択肢がありません</p>
            ) : (
              options.map((opt) => (
                <div
                  key={opt.id}
                  draggable
                  onDragStart={() => handleDragStart(opt.id)}
                  onDragOver={(e) => handleDragOver(e, opt.id)}
                  onDragEnd={handleDragEnd}
                  className={`flex items-center gap-2 p-2 rounded-lg border bg-white transition-shadow ${
                    dragId === opt.id ? "opacity-50 shadow-lg" : "hover:bg-slate-50"
                  }`}
                >
                  {/* ドラッグハンドル */}
                  <span className="text-slate-300 cursor-grab active:cursor-grabbing select-none px-1 text-lg leading-none">
                    ⠿
                  </span>

                  {editingId === opt.id ? (
                    <>
                      <Input
                        value={editingLabel}
                        onChange={(e) => setEditingLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleUpdate(opt.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        className="h-7 text-sm flex-1"
                        autoFocus
                      />
                      <Button
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => handleUpdate(opt.id)}
                      >
                        保存
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => setEditingId(null)}
                      >
                        ✕
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 text-sm">{opt.label}</span>
                      <button
                        onClick={() => { setEditingId(opt.id); setEditingLabel(opt.label); }}
                        className="text-xs text-blue-500 hover:underline px-1"
                      >
                        編集
                      </button>
                      <button
                        onClick={() => setDeleteTarget(opt)}
                        className="text-xs text-red-400 hover:underline px-1"
                      >
                        削除
                      </button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>

          <Separator />

          {/* 新規追加 */}
          <div className="flex gap-2 pt-1">
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              placeholder="新しい選択肢を入力"
              className="h-8 text-sm"
            />
            <Button
              size="sm"
              className="h-8 shrink-0"
              onClick={handleAdd}
              disabled={adding || !newLabel.trim()}
            >
              {adding ? "追加中..." : "+ 追加"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>「{deleteTarget?.label}」を削除</AlertDialogTitle>
            <AlertDialogDescription>
              この選択肢を削除します。既存の通話履歴に登録されたデータは変わりません。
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
