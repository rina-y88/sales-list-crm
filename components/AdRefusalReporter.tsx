"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { onExtensionRefusalReport } from "@/lib/form-autofill";
import {
  clearAdRefusalFromExtension,
  markAdRefusalFromExtension,
} from "@/actions/adRefusal";

/** リード詳細などが受け取るイベント（note=null はチェックを外した） */
export const AD_REFUSAL_EVENT = "pisca:ad-refusal";
export type AdRefusalEventDetail = { leadId: string; requestId: string; note: string | null };

/**
 * Chrome拡張から「フォームのページに営業お断りがあった」と知らせが来たら、
 * そのリードの「営業お断り」にチェックを入れる（どの画面から開いたフォームでも）。
 */
export function AdRefusalReporter() {
  const router = useRouter();
  // 自動で入れたチェックの根拠（読み違いで外すときに使う）
  const notes = useRef(new Map<string, string>());

  useEffect(() => {
    function emit(detail: AdRefusalEventDetail) {
      window.dispatchEvent(new CustomEvent<AdRefusalEventDetail>(AD_REFUSAL_EVENT, { detail }));
    }

    return onExtensionRefusalReport(async (report) => {
      try {
        if (report.type === "refused") {
          const note = await markAdRefusalFromExtension(report.leadId, report.snippet, report.url);
          if (!note) return; // すでにチェック済み
          notes.current.set(report.requestId, note);
          emit({ leadId: report.leadId, requestId: report.requestId, note });
          toast.warning(
            `フォームに営業お断りの記載がありました。「営業お断り」にチェックを入れました（「${report.snippet}」）`,
            { duration: 10000 }
          );
        } else {
          const note = notes.current.get(report.requestId);
          if (!note) return;
          await clearAdRefusalFromExtension(report.leadId, note);
          notes.current.delete(report.requestId);
          emit({ leadId: report.leadId, requestId: report.requestId, note: null });
          toast.info("読み違いとして「営業お断り」のチェックを外しました");
        }
        router.refresh();
      } catch (err) {
        toast.error(
          `「営業お断り」を更新できませんでした：${err instanceof Error ? err.message : String(err)}`
        );
      }
    });
  }, [router]);

  return null;
}
