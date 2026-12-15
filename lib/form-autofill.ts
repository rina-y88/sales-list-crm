"use client";

import { useSyncExternalStore } from "react";
import { FORM_SENDER } from "@/lib/outreach-templates";

/**
 * Chrome拡張「PiscaCreate フォーム自動入力」（extension/ フォルダ）とのやりとり。
 * 拡張が入っていれば、フォームを開いて送信者情報と本文を入力する（送信はしない）。
 */

export type AutofillPayload = typeof FORM_SENDER & {
  subject: string;
  body: string;
};

/** フォームに「件名」欄があるときに入れる件名（下書きに件名がないとき） */
const DEFAULT_FORM_SUBJECT = `Webサイトに関するご案内（${FORM_SENDER.company}）`;

export function buildAutofillPayload(body: string, subject?: string | null): AutofillPayload {
  return { ...FORM_SENDER, subject: subject?.trim() || DEFAULT_FORM_SUBJECT, body };
}

const PAGE_SOURCE = "pisca-crm";
const EXT_SOURCE = "pisca-autofill-ext";

let extensionReady = false;
const listeners = new Set<() => void>();

/** 拡張から：開いたフォームのページに「営業お断り」があった／読み違いとして入力した */
export type ExtensionRefusalReport =
  | { type: "refused"; leadId: string; requestId: string; snippet: string; url: string }
  | { type: "overridden"; leadId: string; requestId: string };

const refusalListeners = new Set<(r: ExtensionRefusalReport) => void>();

export function onExtensionRefusalReport(fn: (r: ExtensionRefusalReport) => void): () => void {
  refusalListeners.add(fn);
  return () => {
    refusalListeners.delete(fn);
  };
}

if (typeof window !== "undefined") {
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.data?.source !== EXT_SOURCE) return;
    const d = e.data;
    if (d.type === "ready" && !extensionReady) {
      extensionReady = true;
      listeners.forEach((fn) => fn());
    }
    if (
      (d.type === "lead-refused" || d.type === "lead-refusal-overridden") &&
      typeof d.leadId === "string" &&
      typeof d.requestId === "string"
    ) {
      const report: ExtensionRefusalReport =
        d.type === "lead-refused"
          ? {
              type: "refused",
              leadId: d.leadId,
              requestId: d.requestId,
              snippet: String(d.snippet ?? ""),
              url: String(d.url ?? ""),
            }
          : { type: "overridden", leadId: d.leadId, requestId: d.requestId };
      refusalListeners.forEach((fn) => fn(report));
    }
  });
  window.postMessage({ source: PAGE_SOURCE, type: "ping" }, window.location.origin);
}

/** 拡張が入っているか */
export function useAutofillExtension(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      window.postMessage({ source: PAGE_SOURCE, type: "ping" }, window.location.origin);
      return () => {
        listeners.delete(onChange);
      };
    },
    () => extensionReady,
    () => false
  );
}

/** フォームを開くたびに付ける ID（営業お断りの知らせを、どの操作のものか見分ける） */
export function newAutofillRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * 拡張にフォームを開いて入力してもらう。
 * 初回は拡張がこのCRMを許可するか確認するため、時間がかかることがある。
 * leadId を渡すと、フォームのページに「営業お断り」があったときに拡張が知らせてくる。
 */
export function openFormWithAutofill(
  url: string,
  payload: AutofillPayload,
  options: { leadId?: string; id?: string } = {}
): Promise<void> {
  const id = options.id ?? newAutofillRequestId();
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      reject(new Error("拡張機能から応答がありません"));
    }, 60_000);
    function onMessage(e: MessageEvent) {
      if (e.source !== window || e.data?.source !== EXT_SOURCE || e.data.id !== id) return;
      if (e.data.type !== "result") return;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      if (e.data.ok) resolve();
      else reject(new Error(e.data.reason || "フォームを開けませんでした"));
    }
    window.addEventListener("message", onMessage);
    window.postMessage(
      { source: PAGE_SOURCE, type: "open-form", id, url, payload, leadId: options.leadId },
      window.location.origin
    );
  });
}
