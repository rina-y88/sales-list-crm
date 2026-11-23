"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createDraftForLead } from "@/actions/outreachDrafts";
import { Button } from "@/components/ui/button";

type RowState =
  | { state: "waiting" }
  | { state: "running" }
  | { state: "done"; step: number }
  | { state: "skipped"; reason: string };

/** チェックしたリードの下書きを、1件ずつ順番に作る（同時には投げない） */
export function BulkDraftPanel({
  targets,
  onClose,
}: {
  targets: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Record<string, RowState>>(() =>
    Object.fromEntries(targets.map((t) => [t.id, { state: "waiting" } as RowState]))
  );
  const [running, setRunning] = useState(true);
  const cancelled = useRef(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      for (const t of targets) {
        if (cancelled.current) break;
        setRows((prev) => ({ ...prev, [t.id]: { state: "running" } }));
        let next: RowState;
        try {
          const res = await createDraftForLead(t.id);
          next = res.ok
            ? { state: "done", step: res.draft.step }
            : { state: "skipped", reason: res.reason };
        } catch (err) {
          next = {
            state: "skipped",
            reason: err instanceof Error ? err.message : "エラーが発生しました",
          };
        }
        setRows((prev) => ({ ...prev, [t.id]: next }));
      }
      setRunning(false);
    })();
  }, [targets]);

  const values = Object.values(rows);
  const finished = values.filter((r) => r.state === "done" || r.state === "skipped").length;
  const made = values.filter((r) => r.state === "done").length;
  const skipped = values.filter((r) => r.state === "skipped").length;

  return (
    <div className="bg-white border border-amber-200 rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="font-medium text-slate-700">
          AI下書きをまとめて作成 {finished} / {targets.length}
          <span className="ml-3 text-sm font-normal text-slate-500">
            作成 {made} 件・作らなかった {skipped} 件
          </span>
        </p>
        <div className="flex gap-2">
          {running ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                cancelled.current = true;
              }}
            >
              途中で止める
            </Button>
          ) : (
            <>
              <Link href="/drafts">
                <Button size="sm">下書き一覧を開く</Button>
              </Link>
              <Button size="sm" variant="outline" onClick={onClose}>
                閉じる
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="h-2 bg-slate-100 rounded overflow-hidden">
        <div
          className="h-full bg-amber-500 transition-all"
          style={{ width: `${(finished / targets.length) * 100}%` }}
        />
      </div>
      <ul className="text-sm divide-y max-h-72 overflow-y-auto">
        {targets.map((t) => {
          const r = rows[t.id];
          return (
            <li key={t.id} className="py-1.5 flex gap-3 items-start">
              <span className="w-24 shrink-0 text-xs pt-0.5">
                {r.state === "waiting" && <span className="text-slate-400">待機中</span>}
                {r.state === "running" && <span className="text-amber-600">作成中…</span>}
                {r.state === "done" && <span className="text-green-700">✓ {r.step}通目</span>}
                {r.state === "skipped" && <span className="text-slate-500">作らなかった</span>}
              </span>
              <Link href={`/leads/${t.id}`} className="text-blue-600 hover:underline shrink-0">
                {t.name}
              </Link>
              {r.state === "skipped" && (
                <span className="text-xs text-red-700">{r.reason}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
