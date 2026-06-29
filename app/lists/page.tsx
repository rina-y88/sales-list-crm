import { getListSummaries } from "@/actions/leads";
import { ListsClient } from "@/components/lists/ListsClient";

export default async function ListsPage() {
  const lists = await getListSummaries();
  return <ListsClient lists={lists} />;
}
