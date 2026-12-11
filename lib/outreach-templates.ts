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

export type TemplateChannel = "form" | "email";

export const TEMPLATE_CHANNEL_LABEL: Record<TemplateChannel, string> = {
  form: "フォーム",
  email: "メール",
};

/** 文面テンプレートで使える差し込み */
export const TEMPLATE_PLACEHOLDERS = [
  { key: "{{会社名}}", desc: "会社名" },
  { key: "{{宛名}}", desc: "代表者名があれば「〇〇 様」、なければ「ご担当者様」" },
  { key: "{{会社宛名}}", desc: "代表者名があれば「会社名（改行）〇〇 様」、なければ「会社名 御中」" },
  { key: "{{代表者名}}", desc: "代表者名（未入力なら空）" },
  { key: "{{業種}}", desc: "業種（未入力なら空）" },
  { key: "{{業種向け}}", desc: "業種があれば「〇〇業界の企業様向けに、」、なければ空" },
  { key: "{{署名}}", desc: "会社情報と配信停止の案内（特定電子メール法の表示）" },
] as const;

export interface OutreachTemplate {
  id: string;
  channel: TemplateChannel;
  name: string;
  /** メールの件名（フォームは null） */
  subject: string | null;
  body: string;
  sort_order: number;
}

/** DB に1件もないときの標準テンプレートの ID（保存前の仮の ID） */
export const BUILTIN_TEMPLATE_ID = "builtin";

/** テンプレートが未登録・DB未準備のときに使う標準文面 */
export const DEFAULT_TEMPLATES: Record<
  TemplateChannel,
  Pick<OutreachTemplate, "name" | "subject" | "body">
> = {
  form: {
    name: "標準（Web集客の改善提案）",
    subject: null,
    body: `{{宛名}}

はじめまして。${SENDER.company}の${SENDER.person}です。

貴社（{{会社名}}）のWebサイト・Googleマップを拝見し、
問い合わせ導線や集客面で改善の余地があると感じ、ご連絡いたしました。

・Google口コミ / MEO
・スマホ表示・問い合わせフォーム
・LINE / SNS 導線

15分程度、改善案をご共有できれば幸いです。
ご検討よろしくお願いいたします。

{{署名}}`,
  },
  email: {
    name: "標準（Web集客の改善提案）",
    subject: "【ご提案】{{会社名}}様のWeb集客・問い合わせ改善について",
    body: `{{会社宛名}}

突然のご連絡失礼いたします。
${SENDER.company}の${SENDER.person}です。

{{業種向け}}貴社のGoogleマップ・公式サイトを拝見し、
問い合わせ・集客導線の改善余地があると感じ、ご連絡いたしました。

・Google口コミ / MEO の改善
・スマホ表示・問い合わせフォームの改善
・LINE / SNS 導線の設計

15分ほどお電話またはオンラインで、
具体的な改善案をご共有できればと思います。

ご多忙のところ恐れ入りますが、
ご検討のほどよろしくお願いいたします。

{{署名}}`,
  },
};

export function builtinTemplate(channel: TemplateChannel): OutreachTemplate {
  return { id: BUILTIN_TEMPLATE_ID, channel, sort_order: 0, ...DEFAULT_TEMPLATES[channel] };
}

/** テンプレートの差し込みを置き換える */
export function renderTemplate(template: string, vars: OutreachTemplateVars): string {
  const rep = vars.representative_name?.trim() ?? "";
  const industry = vars.industry?.trim() ?? "";
  const values: Record<string, string> = {
    会社名: vars.company_name,
    宛名: rep ? `${rep} 様` : "ご担当者様",
    会社宛名: rep ? `${vars.company_name}\n${rep} 様` : `${vars.company_name} 御中`,
    代表者名: rep,
    業種: industry,
    業種向け: industry ? `${industry}業界の企業様向けに、` : "",
    署名: buildSignature(),
  };
  return template.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, key: string) =>
    key in values ? values[key] : m
  );
}

/** 署名（配信停止の案内）が入らないテンプレートか */
export function lacksSignature(template: string): boolean {
  return !/\{\{\s*署名\s*\}\}/.test(template) && !template.includes(SENDER.optOutEmail);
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
