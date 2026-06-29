/** RFC 4180 準拠の簡易 CSV パーサ（クォート内改行対応） */
export function parseCsv(text: string): string[][] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let cols: string[] = [];
  let cur = "";
  let inQuote = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];

    if (inQuote) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuote = false;
        }
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') {
        inQuote = true;
      } else if (ch === ",") {
        cols.push(cur.trim());
        cur = "";
      } else if (ch === "\n") {
        cols.push(cur.trim());
        cur = "";
        if (cols.some((c) => c !== "")) rows.push(cols);
        cols = [];
      } else {
        cur += ch;
      }
    }
  }

  cols.push(cur.trim());
  if (cols.some((c) => c !== "")) rows.push(cols);
  return rows;
}

export function csvHeaders(rows: string[][]): string[] {
  return rows[0]?.map((h) => h.replace(/^\uFEFF/, "").trim()) ?? [];
}
