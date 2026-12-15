import type { Lead, OutreachChannel } from "@/types/database";

export type OutreachGuardLead = Pick<
  Lead,
  "opted_out_at" | "ad_refusal" | "email_source" | "email"
>;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

/**
 * 送信してはいけない理由を返す（送信可なら空配列）。
 * 特定電子メール法対応：配信停止済み・営業お断り・メール取得元不明 は送らない。
 * クライアント（ボタン無効化）とサーバー（createOutreachLog）の両方で使う。
 */
export function getOutreachBlockReasons(
  lead: Partial<OutreachGuardLead>,
  channel: OutreachChannel
): string[] {
  const reasons: string[] = [];

  if (lead.opted_out_at) {
    reasons.push(`配信停止の連絡を受けています（${formatDate(lead.opted_out_at)}）`);
  }
  if (lead.ad_refusal) {
    reasons.push("サイトまたはフォームに「営業お断り」の表記があります");
  }
  if (channel === "email" && lead.email?.trim() && !lead.email_source) {
    reasons.push("メールアドレスの取得元が未設定です（基本情報で設定してください）");
  }

  return reasons;
}
