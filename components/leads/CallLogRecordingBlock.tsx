"use client";

import { useEffect, useState } from "react";
import { getRecordingPlaybackUrl } from "@/actions/callRecording";
import type { CallLog } from "@/types/database";

interface Props {
  log: CallLog;
}

export function CallLogRecordingBlock({ log }: Props) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  const hasRecording = !!log.recording_path;
  const status = log.transcript_status ?? "none";

  useEffect(() => {
    if (!hasRecording || audioUrl) return;
    let cancelled = false;
    setLoading(true);
    getRecordingPlaybackUrl(log.recording_path!)
      .then((url) => {
        if (!cancelled) setAudioUrl(url);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasRecording, log.recording_path, audioUrl]);

  if (!hasRecording && !log.transcript) return null;

  return (
    <div className="border-t pt-2 space-y-2">
      {hasRecording && (
        <div className="flex items-center gap-2 flex-wrap">
          {loading ? (
            <span className="text-xs text-slate-400">音声読込中…</span>
          ) : audioUrl ? (
            <audio controls preload="none" className="h-8 max-w-full" src={audioUrl}>
              お使いのブラウザは音声再生に対応していません
            </audio>
          ) : (
            <span className="text-xs text-slate-400">再生URLを取得できませんでした</span>
          )}
          {log.recording_duration_sec != null && (
            <span className="text-xs text-slate-400">
              {Math.floor(log.recording_duration_sec / 60)}分{log.recording_duration_sec % 60}秒
            </span>
          )}
        </div>
      )}

      {status === "processing" && (
        <p className="text-xs text-blue-600 animate-pulse">📝 文字起こし中…</p>
      )}

      {log.transcript && status !== "processing" && (
        <div>
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="text-xs text-blue-600 hover:underline"
          >
            {showTranscript ? "▲ 文字起こしを閉じる" : "▼ 文字起こしを表示"}
          </button>
          {showTranscript && (
            <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded p-3 border">
              {log.transcript}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
