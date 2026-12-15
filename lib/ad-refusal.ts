/**
 * 「営業お断り」の記載を見つける。
 * extension/content.js の findRefusal と同じ判定（変えるときは両方そろえる）。
 */

export interface AdRefusalHit {
  /** 見つかった文（前後を少し含む） */
  snippet: string;
  /** 見つかったページ */
  url: string;
}

// 「営業時間」「営業日」などは営業のお断りではないので先に伏せる
const NOT_SALES_RE = /営業(時間|日|所|部|中|開始|終了|カレンダー|案内|拠点|エリア)/g;
const REFUSAL_RE =
  /[^。\n]{0,40}(営業|セールス|勧誘|売り込み|広告|宣伝)[^。\n]{0,30}(お断り|ご遠慮|禁止|受け付けて?おりません|受付(し|致し|いたし)ておりません|お控え|控えて|対応(いた|致)しかね|返信(いた|致)しません)[^。\n]{0,20}/;

/** テキストに営業お断りの記載があれば、その部分を返す */
export function findAdRefusal(text: string): string | null {
  const m = text.replace(NOT_SALES_RE, "□□").match(REFUSAL_RE);
  return m ? m[0].replace(/□□/g, "営業…").trim() : null;
}

/** 自動検出の根拠として leads.ad_refusal_note に残す文 */
export function formatAdRefusalNote(hit: AdRefusalHit, via: string): string {
  const date = new Date().toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
  return `自動検出（${via}・${date}）「${hit.snippet}」 ${hit.url}`;
}
