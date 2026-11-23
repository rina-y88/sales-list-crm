import type { Lead } from "@/types/database";

/** 配信停止・営業お断りのバッジ（リード詳細・一覧で共通） */
export function ComplianceBadges({
  lead,
  size = "md",
}: {
  lead: Partial<Pick<Lead, "opted_out_at" | "ad_refusal">>;
  size?: "sm" | "md";
}) {
  const cls =
    size === "sm"
      ? "text-[10px] px-1.5 py-0.5"
      : "text-xs px-2.5 py-1";

  return (
    <>
      {lead.opted_out_at && (
        <span
          className={`${cls} font-medium rounded-full border bg-red-100 text-red-700 border-red-200 whitespace-nowrap`}
          title={`配信停止：${new Date(lead.opted_out_at).toLocaleString("ja-JP")}`}
        >
          配信停止
        </span>
      )}
      {lead.ad_refusal && (
        <span
          className={`${cls} font-medium rounded-full border bg-amber-100 text-amber-800 border-amber-200 whitespace-nowrap`}
        >
          営業お断り
        </span>
      )}
    </>
  );
}
