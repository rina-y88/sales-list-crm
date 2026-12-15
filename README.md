# 営業リスト管理（簡易CRM）

Next.js App Router + Supabase で構築した営業リスト管理 MVP です。

---

## 技術スタック

| 項目 | 技術 |
|---|---|
| フレームワーク | Next.js 15 (App Router) + TypeScript |
| スタイル | Tailwind CSS + shadcn/ui |
| DB / Auth | Supabase (PostgreSQL + Row Level Security) |
| フォーム | react-hook-form + zod (バリデーション) |
| 日付 | date-fns |

## API 方針

データ取得・更新には **Next.js Server Actions** を使用しています（`actions/` ディレクトリ）。  
Server Actions はサーバー側で実行されるため、Supabase の anon キーのみを使いつつ RLS で認可を行います。  
将来的に外部サービスとの連携や Webhook が必要になった場合は `app/api/` に Route Handlers を追加します。

## セットアップ

### 1. 依存関係インストール

```bash
npm install
```

### 2. 環境変数の設定

```bash
cp .env.example .env.local
```

`.env.local` を開き、Supabase ダッシュボード（Settings > API）から以下を貼り付けます。

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...   # または legacy の anon (eyJ...)

# 架電録音の文字起こし（OpenAI Whisper）— 任意
OPENAI_API_KEY=sk-...
```

> **架電録音**: `014_call_recording.sql` 実行後、リード詳細の通話履歴から録音できます。文字起こしには `OPENAI_API_KEY` が必要です。

> **営業お断りの自動チェック**: `019_ad_refusal_note.sql` を実行すると、自動でチェックしたときの根拠（文とページ）がリード詳細に残ります。

> **文面テンプレート**: `018_outreach_templates.sql` 実行後、リード詳細のメール・フォームタブでテンプレートの選択・追加・編集ができます（未実行の間は標準文面のみ）。

> **重要**: URL は Supabase ダッシュボード → **Project Settings → API** の **Project URL** をそのままコピーしてください。  
> 存在しないプロジェクト ID だとログインは必ず失敗します（ブラウザから Supabase に届きません）。

### 3. Supabase マイグレーション実行

Supabase ダッシュボードの **SQL Editor** を開き、`supabase/migrations/001_initial.sql` の内容をすべてコピーして実行してください。

テーブル・インデックス・RLS ポリシーが作成されます。

### 4. Supabase Auth 設定

ダッシュボード → **Authentication > Providers** で Email を有効化してください。

開発中は **Authentication > URL Configuration** の `Site URL` を `http://localhost:3000` に設定してください。

### 5. 開発サーバー起動

```bash
npm run dev
```

`http://localhost:3000` にアクセスするとログインページにリダイレクトされます。

---

## 主要ディレクトリ構成

```
app/
  login/          ログインページ
  leads/          リード一覧
    [id]/         リード詳細 + 通話履歴
actions/
  leads.ts        リードの CRUD + 検索
  callLogs.ts     通話履歴の CRUD
  auth.ts         ログイン / ログアウト
components/
  leads/          一覧・詳細・フォームダイアログ
lib/supabase/     ブラウザ用 / サーバー用クライアント
supabase/migrations/  DDL + RLS ポリシー
types/database.ts  型定義・定数
```

## 機能一覧

- **認証**: メール＋パスワードログイン（サインアップ付き）
- **リード一覧**: ページネーション（30件/ページ）、会社名・電話・都道府県・ステータスで検索、各カラムでソート
- **リード詳細**: 基本情報の編集・保存
- **通話履歴**: 追加・編集・削除（リード詳細画面に統合）
- **RLS**: 認証済みユーザー全員が同一テナントとしてデータを共有（シングルテナント）

## 将来の拡張予定

- マルチテナント対応（`tenant_id` カラム追加 + RLS ポリシー差し替え）
- CSV インポート / エクスポート
- 外部メール送信（SendGrid 等との連携）
- CTI（発信システム）との連携
- 地図 / ルート連携
- Vercel へのデプロイ設定

---

## データベース設計メモ

検索頻度の高いカラム（`company_name`, `phone`, `prefecture`, `status`）にはインデックスを付与しています（`001_initial.sql` 参照）。  
`updated_at` は INSERT/UPDATE 時にトリガーで自動更新されます。
