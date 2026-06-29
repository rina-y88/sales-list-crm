# Octoparse 営業リスト・スコアリング

Octoparse で取得した CSV を処理し、WEBマーケ営業向けにスコアリングする **バッチ用 Python ツール** です。

## CRM との関係

| 役割 | システム |
|------|----------|
| リスト取得・スコアリング・重複削除 | **この Python スクリプト**（別処理） |
| 架電・ステータス管理・通話履歴 | **営業リスト管理 CRM**（Next.js + Supabase） |

**別システム（別フォルダ）として作るのが正解**です。Web サイト取得は時間がかかり、Next.js の Web アプリに組み込むとタイムアウトや負荷の問題が出やすいためです。

### 推奨フロー

```
Octoparse → input.csv → score_leads.py → output.csv / output.xlsx
                                              ↓
                    CRM「リード一覧」→「CSVインポート」→ Supabase（leads テーブル）
```

**送り先**: 営業リスト管理 CRM の **CSVインポート**（`/leads` 画面右上）。  
データは Supabase の **`leads` テーブル** に保存されます。

1. ブラウザで `http://localhost:3000/leads` を開く（本番ならデプロイ先 URL）
2. **CSVインポート** ボタンをクリック
3. Python の出力ファイル `*_scored.csv` を選択
4. プレビューを確認して **インポート**

スコアリング CSV は **列名をそのまま** 読み込めます（`business_name` → 会社名、`category` → 業種 など）。  
`rank` / `score` / `issues` / `proposal_angle` / `next_action` は **備考欄** に自動でまとまります。

**リスト名** で束ねたい場合は、インポート前に CSV に `list_name` 列を足すか、Python 側で列を追加してください（例: `2026-04-Octoparse-渋谷`）。

## セットアップ

```bash
cd scripts/octoparse_scoring
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## 使い方

```bash
python score_leads.py input.csv
# → output/input_scored.csv
# → output/input_scored.xlsx

python score_leads.py input.csv -o ./my_output --delay 1.5
```

### オプション

| オプション | 説明 |
|------------|------|
| `-o`, `--output-dir` | 出力先（既定: `output/`） |
| `--delay` | サイト取得間隔秒（既定: 1.0、サーバー負荷軽減） |
| `--timeout` | HTTP タイムアウト秒（既定: 10） |
| `--no-fetch` | Web 取得をスキップ（スコアリングのみテスト） |

## 入力 CSV カラム

`business_name`, `phone`, `website`, `address`, `rating`, `review_count`, `category`, `google_maps_url`

（ヘッダー名は多少の揺れに対応）

## 出力カラム

`business_name`, `phone`, `website`, `address`, `category`, `rating`, `review_count`, `issues`, `proposal_angle`, `score`, `rank`, `next_action`
