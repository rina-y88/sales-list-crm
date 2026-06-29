"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

function authMessage(msg: string): string {
  if (
    msg.includes("Failed to fetch") ||
    msg.includes("fetch failed") ||
    msg.includes("NetworkError") ||
    msg.includes("ENOTFOUND") ||
    msg.includes("getaddrinfo")
  ) {
    return "Supabase に接続できません。Wi‑Fi・VPN を確認し、しばらく待ってから再試行してください。続く場合は Mac の DNS を 8.8.8.8 などに変更するか、.env.local の URL がダッシュボードの Project URL と一致しているか確認してください。";
  }
  if (msg.includes("Email not confirmed")) {
    return "メールアドレスの確認が完了していません。受信トレイのリンクを開くか、Supabase でメール確認をオフにしてください。";
  }
  if (msg.includes("Invalid login credentials")) {
    return "メールアドレスまたはパスワードが正しくありません。未登録の場合は「アカウントをお持ちでない方はこちら」から登録してください。";
  }
  return msg;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedUp, setSignedUp] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error: signError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signError) throw new Error(signError.message);
        router.refresh();
        router.push("/leads");
      } else {
        const { error: signError } = await supabase.auth.signUp({
          email,
          password,
        });
        if (signError) throw new Error(signError.message);
        setSignedUp(true);
      }
    } catch (err) {
      setError(
        authMessage(
          err instanceof Error ? err.message : "エラーが発生しました"
        )
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">営業リスト管理</CardTitle>
          <CardDescription>
            {mode === "login" ? "ログインしてください" : "アカウントを作成"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {signedUp ? (
            <div className="text-sm text-green-700 bg-green-50 border border-green-200 rounded p-3">
              確認メールを送信しました。メール内のリンクをクリックしてからログインしてください。
              <button
                className="block mt-2 text-blue-600 underline"
                onClick={() => { setSignedUp(false); setMode("login"); }}
              >
                ログインへ
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="email">メールアドレス</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="password">パスワード</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
              </div>
              {error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-2">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "処理中..." : mode === "login" ? "ログイン" : "アカウント作成"}
              </Button>
              <button
                type="button"
                className="text-sm text-slate-500 hover:text-slate-700 w-full text-center"
                onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(null); }}
              >
                {mode === "login" ? "アカウントをお持ちでない方はこちら" : "ログインはこちら"}
              </button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
