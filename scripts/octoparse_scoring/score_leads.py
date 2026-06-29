#!/usr/bin/env python3
"""
Octoparse 営業リスト CSV スコアリング

MEO・HP制作・LINE導線・WEBマーケ支援の提案優先度を付ける。
"""

from __future__ import annotations

import argparse
import re
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import pandas as pd
import requests
from bs4 import BeautifulSoup

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)

INPUT_ALIASES = {
    "business_name": ["business_name", "会社名", "company_name", "name"],
    "phone": ["phone", "電話", "電話番号", "tel"],
    "website": ["website", "web", "url", "site", "webサイト", "homepage"],
    "address": ["address", "住所", "所在地"],
    "rating": ["rating", "評価", "stars"],
    "review_count": ["review_count", "reviews", "口コミ数", "review"],
    "category": ["category", "業種", "industry", "カテゴリ"],
    "google_maps_url": ["google_maps_url", "maps_url", "google_map", "map_url"],
}

OUTPUT_COLUMNS = [
    "business_name",
    "phone",
    "website",
    "address",
    "category",
    "rating",
    "review_count",
    "issues",
    "proposal_angle",
    "score",
    "rank",
    "next_action",
]


@dataclass
class SiteAnalysis:
    fetched: bool = False
    has_ssl: bool | None = None
    title: str = ""
    meta_description: str = ""
    is_wordpress: bool = False
    has_line_link: bool = False
    has_instagram_link: bool = False
    fetch_error: str = ""


@dataclass
class LeadScore:
    issues: list[str] = field(default_factory=list)
    proposal_angles: list[str] = field(default_factory=list)
    score: int = 0
    rank: str = "C"
    next_action: str = ""


def normalize_columns(df: pd.DataFrame) -> pd.DataFrame:
    rename: dict[str, str] = {}
    lower_map = {str(c).strip().lower(): c for c in df.columns}
    for canonical, aliases in INPUT_ALIASES.items():
        for alias in aliases:
            key = alias.lower()
            if key in lower_map:
                rename[lower_map[key]] = canonical
                break
    return df.rename(columns=rename)


def normalize_phone(value: Any) -> str:
    if pd.isna(value):
        return ""
    return re.sub(r"\D", "", str(value))


def normalize_text(value: Any) -> str:
    if pd.isna(value):
        return ""
    return re.sub(r"\s+", " ", str(value).strip())


def normalize_website(value: Any) -> str:
    text = normalize_text(value)
    if not text or text.lower() in {"nan", "none", "-", "なし", "n/a"}:
        return ""
    if not text.startswith(("http://", "https://")):
        text = "https://" + text
    return text


def parse_float(value: Any) -> float | None:
    if pd.isna(value):
        return None
    text = str(value).strip().replace(",", "")
    if not text:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def parse_int(value: Any) -> int | None:
    f = parse_float(value)
    if f is None:
        return None
    return int(f)


def deduplicate(df: pd.DataFrame) -> pd.DataFrame:
    work = df.copy()
    work["_phone_key"] = work["phone"].map(normalize_phone)
    work["_name_key"] = work["business_name"].map(lambda v: normalize_text(v).lower())
    work["_addr_key"] = work["address"].map(lambda v: normalize_text(v).lower())

    # 電話番号が同じ → 重複
    work = work.drop_duplicates(subset=["_phone_key"], keep="first")
    # 電話が空のときは会社名+住所
    empty_phone = work["_phone_key"] == ""
    work_phone = work[~empty_phone]
    work_no_phone = work[empty_phone].drop_duplicates(
        subset=["_name_key", "_addr_key"], keep="first"
    )
    result = pd.concat([work_phone, work_no_phone], ignore_index=True)
    return result.drop(columns=["_phone_key", "_name_key", "_addr_key"])


def fetch_website(url: str, timeout: int) -> tuple[str | None, str | None, bool]:
    """returns (html, final_url, ssl_used)"""
    parsed = urlparse(url)
    host = parsed.netloc or parsed.path
    candidates = []
    if url.startswith("https://"):
        candidates.append(url)
    elif url.startswith("http://"):
        candidates.append(url.replace("http://", "https://", 1))
        candidates.append(url)
    else:
        candidates.append(f"https://{host}")
        candidates.append(f"http://{host}")

    headers = {"User-Agent": USER_AGENT}
    last_error = ""
    for candidate in candidates:
        try:
            resp = requests.get(
                candidate,
                headers=headers,
                timeout=timeout,
                allow_redirects=True,
            )
            resp.encoding = resp.apparent_encoding or "utf-8"
            ssl_used = candidate.startswith("https://") and resp.url.startswith("https://")
            if resp.status_code >= 400:
                last_error = f"HTTP {resp.status_code}"
                continue
            return resp.text, resp.url, ssl_used
        except requests.RequestException as exc:
            last_error = str(exc)
            continue
    return None, None, False if last_error else False


def analyze_site(url: str, timeout: int) -> SiteAnalysis:
    result = SiteAnalysis()
    if not url:
        return result

    html, final_url, ssl_used = fetch_website(url, timeout)
    if html is None:
        result.fetch_error = "サイト取得失敗"
        return result

    result.fetched = True
    result.has_ssl = ssl_used or (final_url or "").startswith("https://")

    soup = BeautifulSoup(html, "html.parser")
    if soup.title and soup.title.string:
        result.title = normalize_text(soup.title.string)

    meta = soup.find("meta", attrs={"name": re.compile(r"description", re.I)})
    if meta and meta.get("content"):
        result.meta_description = normalize_text(meta["content"])

    lower_html = html.lower()
    result.is_wordpress = any(
        token in lower_html
        for token in ("wp-content", "wp-includes", "wordpress", "/wp-json/")
    )
    result.has_line_link = bool(
        re.search(r"https?://(line\.me|lin\.ee|page\.line\.me)/", html, re.I)
        or re.search(r"line://", html, re.I)
    )
    result.has_instagram_link = bool(
        re.search(r"https?://(www\.)?instagram\.com/", html, re.I)
    )
    return result


def build_proposal_angle(issues: list[str], site: SiteAnalysis) -> str:
    angles: list[str] = []
    if "HPなし" in issues:
        angles.append("新規ホームページ制作")
    if "口コミ少ない" in issues or "サービス良いが集客弱い可能性" in issues:
        angles.append("MEO・Google口コミ獲得支援")
    if "SSL未対応" in issues:
        angles.append("SSL化・サイトセキュリティ改善")
    if site.fetched and not site.has_line_link:
        angles.append("LINE公式アカウント導線設計")
    if site.fetched and not site.has_instagram_link:
        angles.append("Instagram連携・SNS集客")
    if site.fetched and (not site.title or not site.meta_description):
        angles.append("SEO基本設定（title/description）")
    if site.is_wordpress:
        angles.append("WordPress運用・改善")
    if not angles:
        angles.append("WEBマーケ総合支援")
    return " / ".join(dict.fromkeys(angles))


def build_next_action(rank: str, issues: list[str]) -> str:
    if rank == "A":
        if "HPなし" in issues:
            return "最優先：HP制作の初回提案アポを取得"
        if "サービス良いが集客弱い可能性" in issues:
            return "最優先：MEO改善提案の架電"
        return "最優先：総合WEBマーケ提案の架電"
    if rank == "B":
        return "HP/LINE/MEOのいずれかに絞った提案メール＋フォローコール"
    return "リスト温存：一括メールまたは低優先フォロー"


def score_lead(
    row: pd.Series,
    site: SiteAnalysis,
) -> LeadScore:
    issues: list[str] = []
    score = 0

    website = normalize_website(row.get("website", ""))
    rating = parse_float(row.get("rating"))
    review_count = parse_int(row.get("review_count"))

    if not website:
        issues.append("HPなし")
        score += 28
    else:
        score += 5

    if review_count is not None and review_count <= 10:
        issues.append("口コミ少ない")
        score += 18

    if (
        rating is not None
        and rating >= 4.3
        and review_count is not None
        and review_count <= 20
    ):
        issues.append("サービス良いが集客弱い可能性")
        score += 22

    if website and site.fetched:
        if site.has_ssl is False:
            issues.append("SSL未対応")
            score += 12
        if not site.title:
            issues.append("titleタグなし")
            score += 6
        if not site.meta_description:
            issues.append("meta descriptionなし")
            score += 6
        if site.is_wordpress:
            issues.append("WordPress")
            score += 4
        if not site.has_line_link:
            issues.append("LINEリンクなし")
            score += 10
        if not site.has_instagram_link:
            issues.append("Instagramリンクなし")
            score += 5
    elif website and site.fetch_error:
        issues.append("サイト確認不可")
        score += 3

    if normalize_phone(row.get("phone")):
        score += 8

    score = min(score, 100)

    if score >= 70:
        rank = "A"
    elif score >= 45:
        rank = "B"
    else:
        rank = "C"

    proposal = build_proposal_angle(issues, site)
    next_action = build_next_action(rank, issues)

    return LeadScore(
        issues=issues,
        proposal_angles=[proposal],
        score=score,
        rank=rank,
        next_action=next_action,
    )


def process_dataframe(
    df: pd.DataFrame,
    *,
    timeout: int,
    delay: float,
    fetch: bool,
) -> pd.DataFrame:
    df = normalize_columns(df)

    required = ["business_name"]
    for col in required:
        if col not in df.columns:
            raise ValueError(f"必須カラム '{col}' がありません。入力: {list(df.columns)}")

    for col in INPUT_ALIASES:
        if col not in df.columns:
            df[col] = ""

    df["business_name"] = df["business_name"].map(normalize_text)
    df["phone"] = df["phone"].map(normalize_text)
    df["website"] = df["website"].map(normalize_website)
    df["address"] = df["address"].map(normalize_text)
    df["category"] = df["category"].map(normalize_text)

    df = deduplicate(df)

    rows: list[dict[str, Any]] = []
    total = len(df)

    for idx, (_, row) in enumerate(df.iterrows(), start=1):
        website = row["website"]
        site = SiteAnalysis()
        if fetch and website:
            print(f"[{idx}/{total}] 取得中: {website}", file=sys.stderr)
            site = analyze_site(website, timeout=timeout)
            if delay > 0 and idx < total:
                time.sleep(delay)
        elif not website:
            pass

        result = score_lead(row, site)

        rows.append(
            {
                "business_name": row["business_name"],
                "phone": row["phone"],
                "website": website if website else "HPなし",
                "address": row["address"],
                "category": row["category"],
                "rating": parse_float(row.get("rating")) or "",
                "review_count": parse_int(row.get("review_count")) or "",
                "issues": " / ".join(result.issues),
                "proposal_angle": result.proposal_angles[0],
                "score": result.score,
                "rank": result.rank,
                "next_action": result.next_action,
            }
        )

    return pd.DataFrame(rows, columns=OUTPUT_COLUMNS)


def main() -> int:
    parser = argparse.ArgumentParser(description="Octoparse 営業リスト CSV スコアリング")
    parser.add_argument("input_csv", help="入力 CSV パス")
    parser.add_argument(
        "-o",
        "--output-dir",
        default="output",
        help="出力ディレクトリ（既定: output）",
    )
    parser.add_argument("--delay", type=float, default=1.0, help="サイト取得間隔（秒）")
    parser.add_argument("--timeout", type=int, default=10, help="HTTP タイムアウト（秒）")
    parser.add_argument(
        "--no-fetch",
        action="store_true",
        help="Web サイト取得をスキップ",
    )
    args = parser.parse_args()

    input_path = Path(args.input_csv)
    if not input_path.exists():
        print(f"エラー: ファイルが見つかりません: {input_path}", file=sys.stderr)
        return 1

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    stem = input_path.stem
    csv_out = output_dir / f"{stem}_scored.csv"
    xlsx_out = output_dir / f"{stem}_scored.xlsx"

    print(f"読み込み: {input_path}", file=sys.stderr)
    df = pd.read_csv(input_path, dtype=str, keep_default_na=False)
    result = process_dataframe(
        df,
        timeout=args.timeout,
        delay=args.delay,
        fetch=not args.no_fetch,
    )

    result.to_csv(csv_out, index=False, encoding="utf-8-sig")
    result.to_excel(xlsx_out, index=False)

    print(f"完了: {len(result)} 件", file=sys.stderr)
    print(f"  CSV  : {csv_out}")
    print(f"  Excel: {xlsx_out}")

    rank_counts = result["rank"].value_counts().to_dict()
    print(f"  ランク: A={rank_counts.get('A', 0)} / B={rank_counts.get('B', 0)} / C={rank_counts.get('C', 0)}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
