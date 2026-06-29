"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** ログインは `app/login/page.tsx` でブラウザ用クライアント経由（セッション Cookie の確実な保存のため）。 */

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
