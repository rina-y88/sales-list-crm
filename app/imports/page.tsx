import { getImportLogs } from "@/actions/importLogs";
import { ImportHistoryClient } from "@/components/imports/ImportHistoryClient";

export default async function ImportsPage() {
  const logs = await getImportLogs();
  return <ImportHistoryClient logs={logs} />;
}
