import { getPendingDrafts } from "@/actions/outreachDrafts";
import { DraftsClient } from "@/components/drafts/DraftsClient";

export default async function DraftsPage() {
  let drafts: Awaited<ReturnType<typeof getPendingDrafts>> = [];
  let loadError: string | null = null;
  try {
    drafts = await getPendingDrafts();
  } catch (err) {
    loadError = err instanceof Error ? err.message : "下書きを読み込めませんでした";
  }
  return <DraftsClient initialDrafts={drafts} loadError={loadError} />;
}
