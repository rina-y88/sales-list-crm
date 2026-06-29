#!/bin/bash
# GitHub push + デプロイ準備スクリプト
set -e

cd "$(dirname "$0")/.."

echo "=== 1. GitHub SSH 接続テスト ==="
if ssh -T git@github.com 2>&1 | grep -q "successfully authenticated"; then
  echo "✓ GitHub SSH OK"
else
  echo "⚠ GitHub SSH 未設定です"
  echo ""
  echo "以下の公開鍵を GitHub に登録してください:"
  echo "  https://github.com/settings/ssh/new"
  echo ""
  cat ~/.ssh/id_ed25519_github.pub 2>/dev/null || echo "（鍵が見つかりません）"
  echo ""
  echo "Title: Mac-mini"
  echo "Key: 上記をコピペ → Add SSH key"
  exit 1
fi

echo ""
echo "=== 2. Git push ==="
git push -u origin main

echo ""
echo "✓ push 完了: https://github.com/rina-y88/sales-list-crm"
echo ""
echo "=== 3. Vercel デプロイ ==="
echo "1. https://vercel.com にログイン（GitHub連携）"
echo "2. Import → rina-y88/sales-list-crm"
echo "3. Environment Variables:"
echo "   NEXT_PUBLIC_SUPABASE_URL"
echo "   NEXT_PUBLIC_SUPABASE_ANON_KEY"
echo "   OPENAI_API_KEY（任意）"
echo "4. Deploy"
echo ""
echo "5. Supabase → Authentication → URL Configuration"
echo "   Site URL: https://（VercelのURL）"
echo "   Redirect URLs: https://（VercelのURL）/**"
