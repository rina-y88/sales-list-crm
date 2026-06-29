/** Supabase 接続に必要な環境変数 */
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) {
    return null;
  }
  return { url, key };
}

export const MISSING_SUPABASE_ENV_MESSAGE =
  "Supabase の環境変数が未設定です。Vercel → Settings → Environment Variables に NEXT_PUBLIC_SUPABASE_URL と NEXT_PUBLIC_SUPABASE_ANON_KEY を追加して Redeploy してください。";
