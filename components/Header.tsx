"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { CallResultOptionsDialog } from "@/components/settings/CallResultOptionsDialog";
import { LeadStatusOptionsDialog } from "@/components/settings/LeadStatusOptionsDialog";

export function Header({ userEmail }: { userEmail: string }) {
  const router = useRouter();
  const [showSettings, setShowSettings] = useState(false);
  const [showCallResults, setShowCallResults] = useState(false);
  const [showStatuses, setShowStatuses] = useState(false);

  async function handleSignOut() {
    await signOut();
    router.push("/login");
  }

  return (
    <>
      <header className="border-b bg-white shadow-sm">
        <div className="max-w-screen-xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/leads" className="font-semibold text-slate-800 text-lg hover:text-slate-600">
              営業リスト管理
            </Link>
            <Link href="/leads" className="text-sm text-slate-500 hover:text-blue-600 font-medium">
              リード一覧
            </Link>
            <Link href="/lists" className="text-sm text-slate-500 hover:text-blue-600 font-medium">
              リスト一覧
            </Link>
            <Link href="/drafts" className="text-sm text-slate-500 hover:text-blue-600 font-medium">
              ✨ AI下書き
            </Link>
            <Link href="/imports" className="text-sm text-slate-500 hover:text-blue-600 font-medium">
              インポート履歴
            </Link>
            <Link href="/analytics" className="text-sm text-slate-500 hover:text-blue-600 font-medium">
              📊 テレアポ分析
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500 hidden sm:block">{userEmail}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSettings(true)}
              className="text-slate-500 hover:text-slate-700"
            >
              ⚙ 設定
            </Button>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              ログアウト
            </Button>
          </div>
        </div>
      </header>

      {/* 設定メニュー */}
      <Dialog open={showSettings} onOpenChange={(o) => !o && setShowSettings(false)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>設定</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 pt-1">
            <button
              onClick={() => { setShowSettings(false); setShowCallResults(true); }}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 text-sm"
            >
              📞 通話結果の選択肢
            </button>
            <button
              onClick={() => { setShowSettings(false); setShowStatuses(true); }}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 text-sm"
            >
              🏷 ステータスの選択肢
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <CallResultOptionsDialog
        open={showCallResults}
        onClose={() => setShowCallResults(false)}
      />
      <LeadStatusOptionsDialog
        open={showStatuses}
        onClose={() => setShowStatuses(false)}
      />
    </>
  );
}
