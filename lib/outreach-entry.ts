import type { DraftEntry } from "@/types/database";

/** 医療機関（みせしるべ・口コミ訴求は使わない） */
const MEDICAL_KEYWORDS = ["歯科", "クリニック", "病院", "医院", "薬局", "診療所", "医療"];

/** 工務店・建築系 → pisca（Web健康診断） */
const PISCA_KEYWORDS = [
  "工務店", "リフォーム", "建築", "建設", "塗装", "外構", "設備", "住宅",
  "不動産", "内装", "左官", "屋根", "水道", "電気工事", "解体", "造園",
];

/** 店舗系 → miseshirube（口コミ） */
const MISESHIRUBE_KEYWORDS = [
  "飲食", "レストラン", "カフェ", "居酒屋", "ラーメン", "焼肉", "寿司", "ベーカリー", "パン",
  "美容", "サロン", "ネイル", "エステ", "まつ", "ヘア", "理容", "整体", "接骨", "整骨",
  "マッサージ", "鍼灸", "小売", "雑貨", "花屋", "ペット", "ジム", "フィットネス",
];

function includesAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

export function isMedicalIndustry(industry: string | null | undefined): boolean {
  return includesAny(industry ?? "", MEDICAL_KEYWORDS);
}

/** 業種から入口を決める。医療機関・判定不能は pisca */
export function decideEntry(industry: string | null | undefined): DraftEntry {
  const text = industry ?? "";
  if (!text || isMedicalIndustry(text)) return "pisca";
  if (includesAny(text, PISCA_KEYWORDS)) return "pisca";
  if (includesAny(text, MISESHIRUBE_KEYWORDS)) return "miseshirube";
  return "pisca";
}
