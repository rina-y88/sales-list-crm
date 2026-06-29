"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createCallLog } from "@/actions/callLogs";
import {
  attachRecordingToCallLog,
  transcribeCallRecording,
} from "@/actions/callRecording";
import type { CallLog } from "@/types/database";
import { DEFAULT_STAFF_NAME } from "@/lib/constants";
import { Button } from "@/components/ui/button";

const BUCKET = "call-recordings";

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const types = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

function formatTimer(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface Props {
  leadId: string;
  staffName?: string;
  onSaved: (log: CallLog) => void;
}

export function CallRecordingPanel({
  leadId,
  staffName = DEFAULT_STAFF_NAME,
  onSaved,
}: Props) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [saving, setSaving] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => () => cleanupStream(), [cleanupStream]);

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("このブラウザは録音に対応していません");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      startTimeRef.current = Date.now();
      setElapsed(0);
      setRecording(true);

      timerRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 500);
    } catch {
      toast.error("マイクへのアクセスが拒否されました。ブラウザの設定を確認してください。");
      cleanupStream();
    }
  }

  async function stopAndSave() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") return;

    setSaving(true);
    setRecording(false);

    const durationSec = Math.max(
      1,
      Math.floor((Date.now() - startTimeRef.current) / 1000)
    );

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });

    cleanupStream();
    mediaRecorderRef.current = null;

    const mimeType = recorder.mimeType || "audio/webm";
    const ext = mimeType.includes("mp4") ? "mp4" : mimeType.includes("ogg") ? "ogg" : "webm";
    const blob = new Blob(chunksRef.current, { type: mimeType });

    if (blob.size < 1000) {
      toast.error("録音データが短すぎます");
      setSaving(false);
      return;
    }

    try {
      const now = new Date();
      const callLog = await createCallLog(leadId, {
        occurred_at: now.toISOString(),
        start_time: now.toTimeString().slice(0, 8),
        staff_name: staffName,
        duration_minutes: Math.round((durationSec / 60) * 10) / 10,
        category: "録音",
        transcript_status: "processing",
      });

      const storagePath = `${leadId}/${callLog.id}.${ext}`;
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, blob, { contentType: mimeType, upsert: true });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      await attachRecordingToCallLog(callLog.id, leadId, storagePath, durationSec);

      const saved: CallLog = {
        ...callLog,
        rep_hit: callLog.rep_hit ?? false,
        recording_path: storagePath,
        recording_duration_sec: durationSec,
        transcript_status: "processing",
        transcript: null,
      };
      onSaved(saved);
      toast.success("録音を保存しました。文字起こし中…");

      transcribeCallRecording(callLog.id, leadId, storagePath).then((result) => {
        onSaved({
          ...saved,
          transcript: result.transcript,
          transcript_status: result.status,
        });
        if (result.status === "done") {
          toast.success("文字起こしが完了しました");
        } else {
          toast.error("文字起こしに問題がありました（詳細は履歴を確認）");
        }
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
      setElapsed(0);
    }
  }

  if (recording) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
          <span className="text-sm font-medium text-red-900">録音中</span>
          <span className="font-mono text-lg text-red-800">{formatTimer(elapsed)}</span>
          <span className="text-xs text-red-700/80">スピーカー通話推奨</span>
        </div>
        <Button
          variant="destructive"
          size="sm"
          onClick={stopAndSave}
          disabled={saving}
        >
          {saving ? "保存中…" : "■ 停止して保存"}
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 flex items-center justify-between flex-wrap gap-3">
      <div className="text-sm text-slate-600">
        <span className="font-medium">🎙 架電録音</span>
        <span className="ml-2 text-xs text-slate-400">
          発信後に開始 → 停止で履歴保存＋文字起こし
        </span>
      </div>
      <Button
        size="sm"
        onClick={startRecording}
        disabled={saving}
        className="bg-red-600 hover:bg-red-700"
      >
        ● 録音開始
      </Button>
    </div>
  );
}
