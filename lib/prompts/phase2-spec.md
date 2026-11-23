# フェーズ2 仕様：AIによる営業文面の下書き生成

送信はまだしない（送信はフェーズ3）。

## 前提
- 文面のルールと型は lib/prompts/sales-writing.md にある。これをシステムプロンプトとして読み込んで使う。中身をコードに書き写さない（原本は claude.ai のスキル pisca-sales-writing。変更するときは両方そろえる）
- 送信してよいかの判定は、フェーズ1の lib/outreach-guard.ts を必ず通す
- Anthropic の公式SDK（@anthropic-ai/sdk）を使う。キーは環境変数 ANTHROPIC_API_KEY（山田が .env.local と Vercel に自分で設定する）。.env.example に項目名だけ追加する。キーが未設定のときは画面に「APIキーが未設定です」と出して落ちないようにする
- モデル名は lib/constants.ts に定数で置く（後で変えられるように）

## 1. 下書きテーブル（マイグレーション supabase/migrations/017_outreach_drafts.sql）
テーブル outreach_drafts：
- id uuid primary key default gen_random_uuid()
- created_at timestamptz not null default now()
- updated_at timestamptz not null default now()（既存の set_updated_at トリガーを使う）
- lead_id uuid not null references public.leads(id) on delete cascade
- step int not null check (step between 1 and 3)（何通目か）
- entry text not null check (entry in ('pisca','miseshirube'))
- channel text not null check (channel in ('email','form'))
- subject text
- body text
- observations jsonb not null default '[]'（AIが相手のサイトで実際に確認した事実のリスト。各要素は { "fact": "何を見たか", "source_url": "どのページか" }）
- status text not null default 'draft' check (status in ('draft','approved','discarded'))
- model text
- error text
インデックス：lead_id、status、created_at desc。
RLS は既存テーブル（outreach_logs）と同じ書き方で、authenticated に select/insert/update/delete を許可。

## 2. 下書きを作る流れ（server action：actions/outreachDrafts.ts）
1. outreach-guard で判定する。止まる場合は理由を返して終わり（下書きは作らない）
2. 何通目かを決める：
   - そのリードの outreach_logs の件数 + 1 が step
   - reply_received が true の記録が1件でもあれば作らない（理由：返信あり）
   - すでに3通送っていれば作らない（理由：シナリオ完了）
   - 前回の送信から日数が足りなければ作らない。2通目は前回から3日以上、3通目は7日以上
3. 入口（entry）を決める：
   - 業種（leads.industry）が工務店・リフォーム・建築・建設・塗装・外構・設備・住宅などなら 'pisca'
   - 飲食・美容・サロン・整体・小売など店舗なら 'miseshirube'
   - 医療機関（歯科・クリニック・病院・医院・薬局を含む）は 'miseshirube' にしない。'pisca' にする
   - 判定できなければ 'pisca'
   - 画面で手動で切り替えられるようにする
4. チャネル：leads.email があり email_source が設定済みなら 'email'、それ以外で contact_form_url があれば 'form'。どちらも無ければ作らない（理由：送り先がない）
5. 相手のサイトを読む：leads.website をサーバー側で取得し、HTMLから本文テキストを取り出す。最大2万文字に切る。タイムアウト10秒。取れなければ空で続行（その場合は observations を空にさせる）
6. Claude に渡す：
   - システムプロンプト：sales-writing.md の全文
   - ユーザー側：リード情報（会社名、業種、都道府県、代表者名または「ご担当者様」）、step、entry、channel、サイトの本文
   - 返してもらう形は JSON のみ：{ "subject": "...", "body": "...", "observations": [{ "fact": "...", "source_url": "..." }] }
   - 1通目で、サイトから具体的に確認できた事実がある場合だけ、その事実を1つ本文に入れてよい。無ければ「拝見しました」と書かない型を使う
   - 署名と配信停止の案内は AI に書かせない。AI の本文の後に、コード側でフェーズ1の共通署名を付ける
   - フォームの場合は件名なしでよい（subject は null 可）
7. チェック：出来上がった本文に {{ や }} が残っていたら保存せずエラー（error 列に理由を入れて status='discarded' で保存してもよい）。JSON が壊れていたら1回だけやり直す
8. outreach_drafts に status='draft' で保存し、model を記録する

## 3. 画面
- リード詳細：「AIで下書きを作る」ボタン。ガードや日数で止まった場合はその理由を表示
- 下書きの表示：件名と本文は編集できる。observations（AIが確認した事実と、そのページのURL）を本文の横か下に表示し、山田が事実確認できるようにする。「承認」「破棄」「作り直す」ボタン
- 承認すると status='approved'
  - メールの場合：件名・本文をコピーするボタン（実際の送信はフェーズ3）
  - フォームの場合：本文をコピーするボタンと、contact_form_url を新しいタブで開くリンク
  - 実際に送ったら「送信済みにする」で outreach_logs に記録（フェーズ1のガードを通る既存の関数を使う）。記録すると下書きと送信記録がひもづくように、outreach_logs に draft_id 列（null 可）を追加してよい
- 下書き一覧ページ（/drafts）：status='draft' の下書きを新しい順に並べ、会社名・何通目・入口・チャネルを表示。その場で承認・破棄できる。ナビゲーションにリンクを追加
- リード一覧：チェックしたリード（最大20件）の下書きをまとめて作るボタン。1件ずつ順番に処理し（同時に投げない）、進み具合と、止まった件の理由を表示する

## 4. 仕上げ
- npm run build が通ることを確認
- 017 の SQL は山田が Supabase の SQL Editor で手動実行するので、手順を最後に教える
- 変更内容がわかるメッセージでコミット

## やらないこと（フェーズ3以降）
- 実際のメール送信、フォームへの自動送信
- Googleマップの情報取得（Googleの規約上スクレイピングしない。必要になったら公式の Places API を検討）
- 名刺の読み取り、Pisca通信の配信
