"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  createOutreachTemplate,
  updateOutreachTemplate,
  deleteOutreachTemplate,
} from "@/actions/outreachTemplates";
import {
  BUILTIN_TEMPLATE_ID,
  DEFAULT_TEMPLATES,
  TEMPLATE_CHANNEL_LABEL,
  TEMPLATE_PLACEHOLDERS,
  lacksSignature,
  renderTemplate,
  type OutreachTemplate,
  type OutreachTemplateVars,
  type TemplateChannel,
} from "@/lib/outreach-templates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Props {
  channel: TemplateChannel;
  onClose: () => void;
  templates: OutreachTemplate[];
  /** 開いたときに編集するテンプレート */
  initialId: string;
  /** プレビューに使うリード情報 */
  previewVars: OutreachTemplateVars;
  /** 一覧が変わったとき（保存・追加・削除）。saved は保存したテンプレート */
  onChange: (templates: OutreachTemplate[], saved?: OutreachTemplate) => void;
}

const NEW_ID = "__new__";

export function OutreachTemplatesDialog({
  channel, onClose, templates, initialId, previewVars, onChange,
}: Props) {
  const isEmail = channel === "email";
  const [editingId, setEditingId] = useState(initialId);
  const current = templates.find((t) => t.id === editingId);
  const [name, setName] = useState(current?.name ?? "");
  const [subject, setSubject] = useState(current?.subject ?? "");
  const [body, setBody] = useState(current?.body ?? "");
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  // 差し込みボタンを押したときに入れる先（最後にフォーカスした欄）
  const [target, setTarget] = useState<"subject" | "body">("body");
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);

  const isNew = editingId === NEW_ID;
  const dirty =
    isNew ||
    name !== current?.name ||
    body !== current?.body ||
    (isEmail && subject !== (current?.subject ?? ""));
  const canDelete =
    !isNew && editingId !== BUILTIN_TEMPLATE_ID &&
    templates.filter((t) => t.id !== BUILTIN_TEMPLATE_ID).length > 1;

  function select(t: OutreachTemplate) {
    setEditingId(t.id);
    setName(t.name);
    setSubject(t.subject ?? "");
    setBody(t.body);
  }

  function startNew() {
    setEditingId(NEW_ID);
    setName("");
    setSubject(DEFAULT_TEMPLATES[channel].subject ?? "");
    setBody(DEFAULT_TEMPLATES[channel].body);
  }

  function insertPlaceholder(key: string) {
    const toSubject = isEmail && target === "subject";
    const el = toSubject ? subjectRef.current : bodyRef.current;
    const value = toSubject ? subject : body;
    const setValue = toSubject ? setSubject : setBody;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    setValue(value.slice(0, start) + key + value.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + key.length, start + key.length);
    });
  }

  async function handleSave() {
    setSaving(true);
    const input = { name, subject: isEmail ? subject : null, body };
    try {
      if (isNew || editingId === BUILTIN_TEMPLATE_ID) {
        // 標準テンプレート（未保存）を編集した場合も新規として DB に保存する
        const created = await createOutreachTemplate(channel, input);
        const rest = templates.filter((t) => t.id !== BUILTIN_TEMPLATE_ID);
        onChange([...rest, created], created);
        select(created);
        toast.success("テンプレートを追加しました");
      } else {
        await updateOutreachTemplate(editingId, channel, input);
        const saved: OutreachTemplate = {
          ...current!,
          name: name.trim(),
          subject: isEmail ? subject.trim() : null,
          body,
        };
        onChange(templates.map((t) => (t.id === editingId ? saved : t)), saved);
        select(saved);
        toast.success("保存しました");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteOutreachTemplate(editingId, channel);
      const rest = templates.filter((t) => t.id !== editingId);
      onChange(rest);
      select(rest[0]);
      toast.success("削除しました");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "削除に失敗しました");
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{TEMPLATE_CHANNEL_LABEL[channel]}文面のテンプレート</DialogTitle>
          <DialogDescription>
            テンプレートはメンバー全員で共有されます。差し込みはリードごとに自動で置き換わります。
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          {/* 一覧 */}
          <div className="space-y-1">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => select(t)}
                className={`w-full text-left text-sm rounded px-3 py-2 border ${
                  t.id === editingId
                    ? "bg-violet-50 border-violet-300 text-violet-900"
                    : "border-transparent hover:bg-slate-50"
                }`}
              >
                {t.name}
              </button>
            ))}
            {isNew && (
              <div className="text-sm rounded px-3 py-2 border bg-violet-50 border-violet-300 text-violet-900">
                （新しいテンプレート）
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full mt-2"
              onClick={startNew}
              disabled={isNew}
            >
              ＋ テンプレートを追加
            </Button>
          </div>

          {/* 編集 */}
          <div className="space-y-3 min-w-0">
            <div className="space-y-1">
              <Label>テンプレート名</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例：工務店向け・施工事例の発信"
              />
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex flex-wrap gap-1">
                {TEMPLATE_PLACEHOLDERS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    title={p.desc}
                    onClick={() => insertPlaceholder(p.key)}
                    disabled={showPreview}
                    className="text-xs font-mono bg-slate-100 hover:bg-slate-200 rounded px-2 py-0.5 disabled:opacity-50"
                  >
                    {p.key}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="text-xs text-blue-600 hover:underline"
              >
                {showPreview ? "編集に戻る" : "このリードでプレビュー"}
              </button>
            </div>
            <p className="text-xs text-slate-400">
              差し込みにマウスを乗せると内容が表示されます。押すとカーソルの位置に入ります。
            </p>

            {isEmail && (
              <div className="space-y-1">
                <Label>件名</Label>
                {showPreview ? (
                  <p className="text-sm border rounded-md px-3 py-2 bg-slate-50">
                    {renderTemplate(subject, previewVars)}
                  </p>
                ) : (
                  <Input
                    ref={subjectRef}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    onFocus={() => setTarget("subject")}
                  />
                )}
              </div>
            )}

            <div className="space-y-1">
              <Label>本文</Label>
              {showPreview ? (
                <pre className="whitespace-pre-wrap text-sm font-mono border rounded-md p-3 bg-slate-50 min-h-[16rem]">
                  {renderTemplate(body, previewVars)}
                </pre>
              ) : (
                <Textarea
                  ref={bodyRef}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onFocus={() => setTarget("body")}
                  rows={14}
                  className="font-mono text-sm"
                />
              )}
              {lacksSignature(body) && (
                <p className="text-xs text-amber-700">
                  {"{{署名}}"} が入っていません。送信者情報と配信停止の案内（特定電子メール法）が載るよう、末尾に入れてください。
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                {canDelete && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-red-600"
                    onClick={() => setDeleteOpen(true)}
                  >
                    削除
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  閉じる
                </Button>
                <Button type="button" onClick={handleSave} disabled={saving || !dirty}>
                  {saving ? "保存中..." : isNew ? "追加" : "保存"}
                </Button>
              </div>
            </div>
          </div>
        </div>

        <AlertDialog open={deleteOpen} onOpenChange={(o) => !o && setDeleteOpen(false)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>テンプレートの削除</AlertDialogTitle>
              <AlertDialogDescription>
                「{current?.name}」を削除します。メンバー全員の一覧から消えます。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>キャンセル</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} disabled={deleting}>
                {deleting ? "削除中..." : "削除"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
