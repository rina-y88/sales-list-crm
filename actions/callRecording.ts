"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { updateCallLog } from "@/actions/callLogs";

const BUCKET = "call-recordings";

export async function getRecordingPlaybackUrl(storagePath: string): Promise<string | null> {
  if (!storagePath) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, 3600);
  if (error) return null;
  return data.signedUrl;
}

export async function attachRecordingToCallLog(
  callLogId: string,
  leadId: string,
  storagePath: string,
  durationSec: number
) {
  await updateCallLog(callLogId, leadId, {
    recording_path: storagePath,
    recording_duration_sec: durationSec,
    transcript_status: "processing",
  });
}

export async function transcribeCallRecording(
  callLogId: string,
  leadId: string,
  storagePath: string
): Promise<{ status: "done" | "error"; transcript: string }> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const transcript =
      "文字起こし未設定: .env.local に OPENAI_API_KEY を追加してください。";
    await updateCallLog(callLogId, leadId, {
      transcript_status: "error",
      transcript,
    });
    return { status: "error", transcript };
  }

  const supabase = await createClient();
  const { data: blob, error: dlError } = await supabase.storage
    .from(BUCKET)
    .download(storagePath);

  if (dlError || !blob) {
    const transcript = `録音ファイルの取得に失敗しました: ${dlError?.message ?? "unknown"}`;
    await updateCallLog(callLogId, leadId, {
      transcript_status: "error",
      transcript,
    });
    return { status: "error", transcript };
  }

  try {
    const ext = storagePath.split(".").pop() ?? "webm";
    const formData = new FormData();
    formData.append("file", blob, `recording.${ext}`);
    formData.append("model", "whisper-1");
    formData.append("language", "ja");
    formData.append("response_format", "text");

    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: formData,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText.slice(0, 200));
    }

    const text = (await res.text()).trim();
    await updateCallLog(callLogId, leadId, {
      transcript: text || "（音声を認識できませんでした）",
      transcript_status: "done",
    });
    revalidatePath(`/leads/${leadId}`);
    return { status: "done", transcript: text || "（音声を認識できませんでした）" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "文字起こしに失敗しました";
    await updateCallLog(callLogId, leadId, {
      transcript_status: "error",
      transcript: msg,
    });
    return { status: "error", transcript: msg };
  }
}
