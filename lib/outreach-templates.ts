import type { Lead } from "@/types/database";

/** 送信者情報（特定電子メール法の表示義務） */
export const SENDER = {
  company: "PiscaCreate株式会社",
  person: "山田",
  personFullName: "山田璃菜",
  address: "大阪府茨木市双葉町10-1 茨木東阪急ビル4F",
  tel: "072-600-0269",
  url: "https://pisca-create.com/",
  optOutEmail: "info@pisca-create.com",
} as const;

/** 問い合わせフォームの自動入力に使う送信者情報（フォームの各欄に入る） */
export const FORM_SENDER = {
  company: SENDER.company,
  companyKana: "ピスカクリエイト",
  lastName: "山田",
  firstName: "璃菜",
  lastNameKana: "ヤマダ",
  firstNameKana: "リナ",
  email: SENDER.optOutEmail,
  tel: SENDER.tel,
  /** 郵便番号（未設定なら空のまま入力しない） */
  zip: "",
  prefecture: "大阪府",
  address: SENDER.address,
  url: SENDER.url,
} as const;

/** 本文末尾の署名＋配信停止の案内 */
export function buildSignature(): string {
  return `――――――――――――――――――――
${SENDER.company}　${SENDER.personFullName}
${SENDER.address}
TEL ${SENDER.tel}
${SENDER.url}
――――――――――――――――――――
今後のご案内が不要な場合は ${SENDER.optOutEmail} までご連絡ください。`;
}

export interface OutreachTemplateVars {
  company_name: string;
  representative_name?: string | null;
  industry?: string | null;
}

export function buildEmailSubject(vars: OutreachTemplateVars): string {
  return `【ご提案】${vars.company_name}様のWeb集客・問い合わせ改善について`;
}

export function buildEmailBody(vars: OutreachTemplateVars): string {
  const rep = vars.representative_name?.trim();
  const greeting = rep ? `${vars.company_name}\n${rep} 様` : `${vars.company_name} 御中`;
  const industryLine = vars.industry
    ? `${vars.industry}業界の企業様向けに、`
    : "";

  return `${greeting}

突然のご連絡失礼いたします。
${SENDER.company}の${SENDER.person}です。

${industryLine}貴社のGoogleマップ・公式サイトを拝見し、
問い合わせ・集客導線の改善余地があると感じ、ご連絡いたしました。

・Google口コミ / MEO の改善
・スマホ表示・問い合わせフォームの改善
・LINE / SNS 導線の設計

15分ほどお電話またはオンラインで、
具体的な改善案をご共有できればと思います。

ご多忙のところ恐れ入りますが、
ご検討のほどよろしくお願いいたします。

${buildSignature()}`;
}

export function buildFormBody(vars: OutreachTemplateVars): string {
  const rep = vars.representative_name?.trim();
  const greeting = rep ? `${rep} 様` : "ご担当者様";

  return `${greeting}

はじめまして。${SENDER.company}の${SENDER.person}です。

貴社（${vars.company_name}）のWebサイト・Googleマップを拝見し、
問い合わせ導線や集客面で改善の余地があると感じ、ご連絡いたしました。

・Google口コミ / MEO
・スマホ表示・問い合わせフォーム
・LINE / SNS 導線

15分程度、改善案をご共有できれば幸いです。
ご検討よろしくお願いいたします。

${buildSignature()}`;
}

export function templateVarsFromLead(
  lead: Pick<Lead, "company_name" | "representative_name" | "industry">
): OutreachTemplateVars {
  return {
    company_name: lead.company_name,
    representative_name: lead.representative_name,
    industry: lead.industry,
  };
}

export function resolveFormUrl(lead: Pick<Lead, "contact_form_url" | "website">): string | null {
  const form = lead.contact_form_url?.trim();
  if (form) return form;
  const site = lead.website?.trim();
  if (site) return site;
  return null;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  const params = new URLSearchParams();
  params.set("subject", subject);
  params.set("body", body);
  return `mailto:${encodeURIComponent(email)}?${params.toString()}`;
}
