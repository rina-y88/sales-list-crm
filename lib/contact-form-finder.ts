import "server-only";
import { fetchHtml, isFetchableUrl } from "@/lib/site-text";

/**
 * 会社サイトから「お問い合わせフォーム」のURLを探す。
 * トップページのリンクから候補を拾い、実際に開いてフォームがあるかを確かめる。
 */

export type FoundContactForm = {
  url: string;
  /** 開いてフォーム（入力欄）があることを確認できたか */
  verified: boolean;
};

const LINK_TEXT_RE = /お?問い?合わ?せ|問合せ|ご相談|コンタクト|contact|inquiry|enquiry/i;
const LINK_HREF_RE = /contact|inquiry|enquiry|toiawase|otoiawase|toiawse|mailform|\bform\b/i;
const NEGATIVE_RE = /採用|求人|リクルート|エントリー|recruit|entry|career|job|login|ログイン|privacy|プライバシー/i;
const FORM_SERVICE_RE =
  /(form\.run|formrun|tayori\.com|docs\.google\.com\/forms|forms\.gle|hsforms|hubspot|form-mailer\.jp|formzu|formmailer|cf-form|bizer|mtame|formbridge|kintone)/i;
const FALLBACK_PATHS = ["/contact/", "/inquiry/", "/contact.html", "/otoiawase/", "/toiawase/", "/contact.php"];

const TOP_TIMEOUT_MS = 8_000;
const PAGE_TIMEOUT_MS = 6_000;

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function sameSite(a: URL, b: URL): boolean {
  const strip = (h: string) => h.replace(/^www\./, "");
  return strip(a.hostname) === strip(b.hostname);
}

type Candidate = { url: string; score: number };

/** ページ内の <a> から問い合わせページらしいリンクを点数順に返す */
export function findContactLinks(html: string, pageUrl: string): Candidate[] {
  const base = new URL(pageUrl);
  const found = new Map<string, number>();

  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = m[1];
    const hrefRaw = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const href = decode((hrefRaw?.[1] ?? hrefRaw?.[2] ?? hrefRaw?.[3] ?? "").trim());
    if (!href || /^(mailto:|tel:|javascript:|#)/i.test(href)) continue;

    let abs: URL;
    try {
      abs = new URL(href, base);
    } catch {
      continue;
    }
    if (abs.protocol !== "http:" && abs.protocol !== "https:") continue;
    abs.hash = "";

    const inner = m[2];
    const alt = [...inner.matchAll(/alt\s*=\s*["']([^"']*)["']/gi)].map((x) => x[1]).join(" ");
    const title = attrs.match(/(?:title|aria-label)\s*=\s*["']([^"']*)["']/i)?.[1] ?? "";
    const text = decode(`${inner.replace(/<[^>]+>/g, " ")} ${alt} ${title}`)
      .replace(/\s+/g, " ")
      .trim();

    const isService = FORM_SERVICE_RE.test(abs.href);
    if (!sameSite(abs, base) && !isService) continue;
    if (abs.href === base.href) continue;

    let score = 0;
    if (LINK_TEXT_RE.test(text)) score += text.length <= 20 ? 4 : 3;
    if (LINK_HREF_RE.test(abs.pathname + abs.search)) score += 2;
    if (isService) score += 2;
    if (NEGATIVE_RE.test(text) || NEGATIVE_RE.test(abs.pathname)) score -= 4;
    if (score < 2) continue;

    const key = abs.href;
    found.set(key, Math.max(found.get(key) ?? 0, score));
  }

  return [...found.entries()]
    .map(([url, score]) => ({ url, score }))
    .sort((a, b) => b.score - a.score);
}

/** 入力欄のあるフォーム（または外部フォームサービスの埋め込み）があるか */
export function hasContactForm(html: string): boolean {
  if (/<textarea\b/i.test(html) && /<(form|input)\b/i.test(html)) return true;
  if (/<iframe\b[^>]*src\s*=\s*["'][^"']*/i.test(html)) {
    for (const m of html.matchAll(/<iframe\b[^>]*src\s*=\s*["']([^"']*)["']/gi)) {
      if (FORM_SERVICE_RE.test(m[1])) return true;
    }
  }
  // HubSpot・formrun などのスクリプト埋め込み
  if (/hsforms\.net|hbspt\.forms|formrun|form\.run/i.test(html)) return true;
  // テキストエリアがなくても、メール欄のあるフォーム
  const form = html.match(/<form\b[\s\S]*?<\/form>/gi) ?? [];
  return form.some((f) => /type\s*=\s*["']?email|name\s*=\s*["'][^"']*mail/i.test(f));
}

/**
 * Webサイトから問い合わせフォームのURLを探す。
 * budgetMs を超えそうになったら、そこまでで一番良い候補を返す。
 */
export async function findContactFormUrl(
  website: string,
  budgetMs = 25_000,
  /** 開いたページごとに呼ばれる（営業お断りの確認などに使う） */
  onPage?: (page: { url: string; html: string }) => void
): Promise<FoundContactForm | null> {
  const deadline = Date.now() + budgetMs;
  const left = () => deadline - Date.now();

  const top = await fetchHtml(website, Math.min(TOP_TIMEOUT_MS, budgetMs));
  if (!top) return null;
  onPage?.(top);

  const candidates = findContactLinks(top.html, top.url);
  const tried = new Set<string>();

  async function check(url: string): Promise<{ ok: boolean; page: { url: string; html: string } | null }> {
    tried.add(url);
    if (left() < 1_500) return { ok: false, page: null };
    const page = await fetchHtml(url, Math.min(PAGE_TIMEOUT_MS, left()));
    if (page) onPage?.(page);
    return { ok: !!page && hasContactForm(page.html), page };
  }

  // 1. リンク候補を上から3つまで確かめる
  for (const c of candidates.slice(0, 3)) {
    const { ok, page } = await check(c.url);
    if (ok && page) return { url: page.url, verified: true };
    // 「お問い合わせ」ページの中に、さらにフォームへのリンクがある場合
    if (page) {
      const inner = findContactLinks(page.html, page.url).find(
        (x) => !tried.has(x.url) && /form|フォーム/i.test(x.url)
      );
      if (inner) {
        const second = await check(inner.url);
        if (second.ok && second.page) return { url: second.page.url, verified: true };
      }
    }
  }

  // 2. よくあるパスを試す（リンクが JavaScript で作られているサイト向け）
  const origin = new URL(top.url).origin;
  for (const path of FALLBACK_PATHS) {
    const url = `${origin}${path}`;
    if (tried.has(url) || !isFetchableUrl(url)) continue;
    const { ok, page } = await check(url);
    if (ok && page) return { url: page.url, verified: true };
  }

  // 3. 確かめられなかったが、はっきりした「お問い合わせ」リンクがあればそれを返す
  //    （フォームが JavaScript で描かれていて HTML からは見えないサイト）
  const best = candidates[0];
  if (best && best.score >= 4) return { url: best.url, verified: false };
  return null;
}
