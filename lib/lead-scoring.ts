import type { HeatRank } from "@/types/database";

export interface OctoparseRawRow {
  business_name: string;
  phone: string;
  website: string;
  address: string;
  rating: number | null;
  review_count: number | null;
  category: string;
  google_maps_url: string;
  search_keyword: string;
}

export interface SiteAnalysis {
  fetched: boolean;
  has_ssl: boolean | null;
  title: string;
  meta_description: string;
  is_wordpress: boolean;
  has_line_link: boolean;
  has_instagram_link: boolean;
  fetch_error: string;
}

export interface ScoredLead {
  company_name: string;
  phone: string | null;
  website: string | null;
  address: string | null;
  prefecture: string | null;
  industry: string | null;
  status: string;
  list_name: string | null;
  heat_rank: HeatRank | null;
  notes: string | null;
  google_maps_url: string | null;
  score: number;
  rank: "A" | "B" | "C";
}

const PREFECTURE_RE =
  /(北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県)/;

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeWebsite(value: string): string {
  const text = normalizeText(value);
  if (!text || ["nan", "none", "-", "なし", "n/a"].includes(text.toLowerCase())) {
    return "";
  }
  if (!text.startsWith("http://") && !text.startsWith("https://")) {
    return `https://${text}`;
  }
  return text;
}

export function extractPrefecture(address: string): string | null {
  const m = address.match(PREFECTURE_RE);
  return m?.[1] ?? null;
}

export function dedupeOctoparseRows(rows: OctoparseRawRow[]): {
  unique: OctoparseRawRow[];
  removed: number;
} {
  const seenPhones = new Set<string>();
  const seenNameAddr = new Set<string>();
  const unique: OctoparseRawRow[] = [];

  for (const row of rows) {
    const phoneKey = normalizePhone(row.phone);
    if (phoneKey) {
      if (seenPhones.has(phoneKey)) continue;
      seenPhones.add(phoneKey);
      unique.push(row);
      continue;
    }
    const nameAddrKey = `${normalizeText(row.business_name).toLowerCase()}|${normalizeText(row.address).toLowerCase()}`;
    if (seenNameAddr.has(nameAddrKey)) continue;
    seenNameAddr.add(nameAddrKey);
    unique.push(row);
  }

  return { unique, removed: rows.length - unique.length };
}

export async function analyzeWebsite(url: string, timeoutMs = 8000): Promise<SiteAnalysis> {
  const empty: SiteAnalysis = {
    fetched: false,
    has_ssl: null,
    title: "",
    meta_description: "",
    is_wordpress: false,
    has_line_link: false,
    has_instagram_link: false,
    fetch_error: "",
  };

  if (!url) return empty;

  const candidates = url.startsWith("http://")
    ? [url.replace("http://", "https://"), url]
    : [url, url.replace("https://", "http://")];

  for (const candidate of candidates) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(candidate, {
        signal: controller.signal,
        redirect: "follow",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; LeadScoringBot/1.0)",
        },
      });
      clearTimeout(timer);

      if (!res.ok) {
        empty.fetch_error = `HTTP ${res.status}`;
        continue;
      }

      const html = await res.text();
      const finalUrl = res.url;
      const hasSsl = candidate.startsWith("https://") && finalUrl.startsWith("https://");

      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = titleMatch ? normalizeText(titleMatch[1].replace(/<[^>]+>/g, "")) : "";

      const metaMatch = html.match(
        /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i
      ) ?? html.match(
        /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i
      );
      const metaDescription = metaMatch ? normalizeText(metaMatch[1]) : "";

      const lower = html.toLowerCase();
      return {
        fetched: true,
        has_ssl: hasSsl,
        title,
        meta_description: metaDescription,
        is_wordpress: ["wp-content", "wp-includes", "wordpress", "/wp-json/"].some(
          (t) => lower.includes(t)
        ),
        has_line_link: /https?:\/\/(line\.me|lin\.ee|page\.line\.me)\//i.test(html) || /line:\/\//i.test(html),
        has_instagram_link: /https?:\/\/(www\.)?instagram\.com\//i.test(html),
        fetch_error: "",
      };
    } catch {
      empty.fetch_error = "サイト取得失敗";
    }
  }

  return empty;
}

function buildProposalAngle(issues: string[], site: SiteAnalysis): string {
  const angles: string[] = [];
  if (issues.includes("HPなし")) angles.push("新規ホームページ制作");
  if (issues.includes("口コミ少ない") || issues.includes("サービス良いが集客弱い可能性")) {
    angles.push("MEO・Google口コミ獲得支援");
  }
  if (issues.includes("SSL未対応")) angles.push("SSL化・サイトセキュリティ改善");
  if (site.fetched && !site.has_line_link) angles.push("LINE公式アカウント導線設計");
  if (site.fetched && !site.has_instagram_link) angles.push("Instagram連携・SNS集客");
  if (site.fetched && (!site.title || !site.meta_description)) {
    angles.push("SEO基本設定（title/description）");
  }
  if (site.is_wordpress) angles.push("WordPress運用・改善");
  if (angles.length === 0) angles.push("WEBマーケ総合支援");
  return [...new Set(angles)].join(" / ");
}

function buildNextAction(rank: "A" | "B" | "C", issues: string[]): string {
  if (rank === "A") {
    if (issues.includes("HPなし")) return "最優先：HP制作の初回提案アポを取得";
    if (issues.includes("サービス良いが集客弱い可能性")) return "最優先：MEO改善提案の架電";
    return "最優先：総合WEBマーケ提案の架電";
  }
  if (rank === "B") return "HP/LINE/MEOのいずれかに絞った提案メール＋フォローコール";
  return "リスト温存：一括メールまたは低優先フォロー";
}

function scoreRow(row: OctoparseRawRow, site: SiteAnalysis) {
  const issues: string[] = [];
  let score = 0;
  const website = normalizeWebsite(row.website);

  if (!website) {
    issues.push("HPなし");
    score += 28;
  } else {
    score += 5;
  }

  if (row.review_count != null && row.review_count <= 10) {
    issues.push("口コミ少ない");
    score += 18;
  }

  if (
    row.rating != null &&
    row.rating >= 4.3 &&
    row.review_count != null &&
    row.review_count <= 20
  ) {
    issues.push("サービス良いが集客弱い可能性");
    score += 22;
  }

  if (website && site.fetched) {
    if (site.has_ssl === false) {
      issues.push("SSL未対応");
      score += 12;
    }
    if (!site.title) {
      issues.push("titleタグなし");
      score += 6;
    }
    if (!site.meta_description) {
      issues.push("meta descriptionなし");
      score += 6;
    }
    if (site.is_wordpress) issues.push("WordPress");
    if (site.is_wordpress) score += 4;
    if (!site.has_line_link) {
      issues.push("LINEリンクなし");
      score += 10;
    }
    if (!site.has_instagram_link) {
      issues.push("Instagramリンクなし");
      score += 5;
    }
  } else if (website && site.fetch_error) {
    issues.push("サイト確認不可");
    score += 3;
  }

  if (normalizePhone(row.phone)) score += 8;
  score = Math.min(score, 100);

  const rank: "A" | "B" | "C" = score >= 70 ? "A" : score >= 45 ? "B" : "C";
  const heatRank: HeatRank | null = rank === "A" ? "A" : rank === "B" ? "B" : "C";

  return {
    issues,
    score,
    rank,
    heat_rank: heatRank,
    proposal_angle: buildProposalAngle(issues, site),
    next_action: buildNextAction(rank, issues),
  };
}

export async function scoreOctoparseRows(
  rows: OctoparseRawRow[],
  options: { fetchSites: boolean; maxSiteFetches: number; siteDelayMs: number }
): Promise<ScoredLead[]> {
  const results: ScoredLead[] = [];
  let fetched = 0;

  for (const row of rows) {
    const website = normalizeWebsite(row.website);
    let site: SiteAnalysis = {
      fetched: false,
      has_ssl: null,
      title: "",
      meta_description: "",
      is_wordpress: false,
      has_line_link: false,
      has_instagram_link: false,
      fetch_error: "",
    };

    if (options.fetchSites && website && fetched < options.maxSiteFetches) {
      site = await analyzeWebsite(website);
      fetched += 1;
      if (options.siteDelayMs > 0) {
        await new Promise((r) => setTimeout(r, options.siteDelayMs));
      }
    }

    const scored = scoreRow(row, site);
    const noteLines = [
      `ランク: ${scored.rank}`,
      `スコア: ${scored.score}`,
      scored.issues.length > 0 ? `課題: ${scored.issues.join(" / ")}` : null,
      `提案軸: ${scored.proposal_angle}`,
      `次アクション: ${scored.next_action}`,
      row.google_maps_url ? `Google Maps: ${row.google_maps_url}` : null,
      row.rating != null ? `Google評価: ${row.rating}` : null,
      row.review_count != null ? `口コミ数: ${row.review_count}` : null,
    ].filter(Boolean);

    results.push({
      company_name: normalizeText(row.business_name),
      phone: normalizeText(row.phone) || null,
      website: website || null,
      address: normalizeText(row.address) || null,
      prefecture: extractPrefecture(row.address),
      industry: normalizeText(row.category) || null,
      status: "未対応",
      list_name: normalizeText(row.search_keyword) || null,
      heat_rank: scored.heat_rank,
      notes: noteLines.join("\n"),
      google_maps_url: normalizeText(row.google_maps_url) || null,
      score: scored.score,
      rank: scored.rank,
    });
  }

  return results;
}

/** Octoparse GBP 形式のヘッダーか判定 */
export function isOctoparseGbpCsv(headers: string[]): boolean {
  const set = new Set(headers.map((h) => h.replace(/^\uFEFF/, "").trim()));
  return set.has("タイトル") && (set.has("電話番号") || set.has("Webサイト"));
}

/** ヘッダー名のゆらぎを Octoparse 内部形式にマッピング */
const OCTOPARSE_HEADER_MAP: Record<string, keyof OctoparseRawRow> = {
  タイトル: "business_name",
  business_name: "business_name",
  電話番号: "phone",
  phone: "phone",
  Webサイト: "website",
  website: "website",
  住所: "address",
  address: "address",
  評価: "rating",
  rating: "rating",
  レビューの数: "review_count",
  review_count: "review_count",
  カテゴリ: "category",
  category: "category",
  URL: "google_maps_url",
  google_maps_url: "google_maps_url",
  検索キーワード: "search_keyword",
  search_keyword: "search_keyword",
};

export function parseOctoparseRows(
  headers: string[],
  dataRows: string[][]
): OctoparseRawRow[] {
  const colIndex: Partial<Record<keyof OctoparseRawRow, number>> = {};
  headers.forEach((h, i) => {
    const key = OCTOPARSE_HEADER_MAP[h.replace(/^\uFEFF/, "").trim()];
    if (key) colIndex[key] = i;
  });

  const rows: OctoparseRawRow[] = [];
  for (const row of dataRows) {
    const get = (key: keyof OctoparseRawRow) => {
      const idx = colIndex[key];
      return idx !== undefined ? (row[idx]?.trim() ?? "") : "";
    };
    const name = get("business_name");
    if (!name) continue;

    const ratingRaw = get("rating");
    const reviewRaw = get("review_count");

    rows.push({
      business_name: name,
      phone: get("phone"),
      website: get("website"),
      address: get("address"),
      rating: ratingRaw ? parseFloat(ratingRaw.replace(/,/g, "")) : null,
      review_count: reviewRaw ? parseInt(reviewRaw.replace(/,/g, ""), 10) : null,
      category: get("category"),
      google_maps_url: get("google_maps_url"),
      search_keyword: get("search_keyword"),
    });
  }
  return rows;
}

export function defaultListNameFromFileName(fileName: string): string {
  return fileName.replace(/\.csv$/i, "").trim();
}
