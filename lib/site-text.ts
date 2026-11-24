import "server-only";

const MAX_CHARS = 20_000;
const TIMEOUT_MS = 10_000;

export interface SiteText {
  /** 実際に取得したページのURL（リダイレクト後） */
  url: string;
  text: string;
}

function isFetchableUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname;
    // 社内・ローカル宛てには取りに行かない
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
      host === "0.0.0.0" ||
      host.startsWith("[")
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

export function htmlToText(html: string): string {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  const body = html
    .replace(/<(script|style|noscript|svg|iframe|template|title)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|p|div|li|h[1-6]|tr|section|article|header|footer)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(`${title}\n${body}`)
    .replace(/[ \t　]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return text;
}

export { isFetchableUrl };

/** HTML を取得する（リダイレクト後のURLつき）。取れなければ null */
export async function fetchHtml(
  raw: string | null | undefined,
  timeoutMs: number = TIMEOUT_MS
): Promise<{ url: string; html: string } | null> {
  if (!raw) return null;
  const url = isFetchableUrl(raw);
  if (!url) return null;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PiscaCreateSalesCRM/1.0)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "ja,en;q=0.5",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (type && !type.includes("html")) return null;
    return { url: res.url || url.toString(), html: await res.text() };
  } catch {
    return null;
  }
}

/**
 * 相手のサイトのトップページを取得して本文テキストにする。
 * 取れなければ null（呼び出し側はサイト情報なしで続行する）。
 */
export async function fetchSiteText(website: string | null | undefined): Promise<SiteText | null> {
  const page = await fetchHtml(website);
  if (!page) return null;
  const text = htmlToText(page.html).slice(0, MAX_CHARS);
  if (!text) return null;
  return { url: page.url, text };
}
