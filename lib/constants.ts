/** デフォルト担当者（単独架電想定） */
export const DEFAULT_STAFF_NAME = "山田";

/** AI下書き生成に使う Claude のモデル（変更はここだけ） */
export const AI_DRAFT_MODEL = "claude-sonnet-5-5";

/**
 * みせしるべの申込・問い合わせ用 LINE URL（例: https://lin.ee/xxxx）。
 * 空のあいだは、みせしるべの下書きは作らない（{{LINE_URL}} が埋められないため）。
 */
export const MISESHIRUBE_LINE_URL = "https://line.me/R/ti/p/%40633qdbks";

/** 2通目・3通目は、前回送信から何日あけるか */
export const DRAFT_STEP_MIN_DAYS: Record<number, number> = { 2: 3, 3: 7 };

/** まとめて下書きを作る上限件数 */
export const BULK_DRAFT_LIMIT = 20;
