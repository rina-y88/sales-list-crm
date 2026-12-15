"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { findContactFormForLead } from "@/actions/contactForm";
import { Button } from "@/components/ui/button";

type RowState = (
  | { state: "waiting" }
  | { state: "running" }
  | { state: "found"; url: string; verified: boolean; alreadySet: boolean }
  | { state: "notFound"; reason: string }
) & { adRefusal?: boolean };

/** チェックしたリードの問い合わせフォームURLを、1件ずつサイトから探す */
export function BulkFormFinderPanel({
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
          const res = await findContactFormForLead(t.id);
          next = res.ok
            ? { state: "found", url: res.url, verified: res.verified, alreadySet: res.alreadySet }
            : { state: "notFound", reason: res.reason };
          next.adRefusal = !!res.adRefusalNote;
        } catch {
          next = { state: "notFound", reason: "エラーが発生しました" };
        }
        setRows((prev) => ({ ...prev, [t.id]: next }));
      }
      setRunning(false);
    })();
  }, [targets]);

  const values = Object.values(rows);
  const finished = values.filter((r) => r.state === "found" || r.state === "notFound").length;
  const found = values.filter((r) => r.state === "found" && !r.alreadySet).length;
  const notFound = values.filter((r) => r.state === "notFound").length;
  const refused = values.filter((r) => r.adRefusal).length;

  return (
    <div className="bg-white border border-violet-200 rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="font-medium text-slate-700">
          フォームURLを探す {finished} / {targets.length}
          <span className="ml-3 text-sm font-normal text-slate-500">
            見つかった {found} 件・見つからない {notFound} 件
            {refused > 0 && <span className="text-red-700">・営業お断り {refused} 件</span>}
          </span>
        </p>
        {running ? (
          <Button size="sm" variant="outline" onClick={() => (cancelled.current = true)}>
            途中で止める
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={onClose}>
            閉じる
          </Button>
        )}
      </div>
      <div className="h-2 bg-slate-100 rounded overflow-hidden">
        <div
          className="h-full bg-violet-500 transition-all"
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
                {r.state === "running" && <span className="text-violet-600">探しています…</span>}
                {r.state === "found" &&
                  (r.alreadySet ? (
                    <span className="text-slate-500">登録済み</span>
                  ) : r.verified ? (
                    <span className="text-green-700">✓ 見つかった</span>
                  ) : (
                    <span className="text-amber-700">要確認</span>
                  ))}
                {r.state === "notFound" && <span className="text-slate-500">見つからない</span>}
              </span>
              <Link href={`/leads/${t.id}`} className="text-blue-600 hover:underline shrink-0">
                {t.name}
              </Link>
              {r.state === "found" && (
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-slate-500 hover:underline break-all"
                >
                  {r.url}
                </a>
              )}
              {r.state === "notFound" && <span className="text-xs text-red-700">{r.reason}</span>}
              {r.adRefusal && (
                <span className="text-xs shrink-0 rounded bg-red-50 border border-red-200 text-red-700 px-1.5">
                  営業お断り→チェック済み
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {!running && (
        <p className="text-xs text-slate-500">
          「要確認」は、問い合わせページらしいリンクは見つかったものの、フォームがあるか確かめられなかったものです。開いて確認してください。
          開いたページに営業お断りの記載があったリードは、自動で「営業お断り」にチェックを入れています（根拠はリード詳細に残っています）。
        </p>
      )}
    </div>
  );
}
