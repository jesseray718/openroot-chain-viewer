export const CLAIM_LABELS = ["SEEN", "INFERRED", "NOT SHOWN", "OPERATOR-REPORTED", "CLAIMED"] as const;
export type ClaimLabel = (typeof CLAIM_LABELS)[number];

export interface ClaimRow {
  claim: string;
  label: string;
  identifier: string;
  component: string;
  prior_grade: string;
}

export interface TaskRow {
  id: string;
  command: string;
  threshold: string;
  status: string;
}

function parseTsv(text: string, requiredColumns: string[]): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  const header = lines[0]?.split("\t").map((column) => column.trim()) ?? [];
  const missing = requiredColumns.filter((column) => !header.includes(column));
  if (missing.length > 0) throw new Error(`Missing TSV columns: ${missing.join(", ")}`);

  return lines.slice(1).map((line) => {
    const values = line.split("\t");
    const row: Record<string, string> = {};
    for (const column of requiredColumns) {
      const index = header.indexOf(column);
      row[column] = (index >= 0 ? values[index] : "")?.trim() ?? "";
    }
    return row;
  });
}

export function parseClaimsTsv(text: string): ClaimRow[] {
  const columns = ["claim", "label", "identifier", "component", "prior_grade"];
  return parseTsv(text, columns).map((row) => ({
    claim: row["claim"] ?? "",
    label: row["label"] ?? "",
    identifier: row["identifier"] ?? "",
    component: row["component"] ?? "",
    prior_grade: row["prior_grade"] ?? "",
  }));
}

export function parseTasksTsv(text: string): TaskRow[] {
  const columns = ["id", "command", "threshold", "status"];
  return parseTsv(text, columns).map((row) => ({
    id: row["id"] ?? "",
    command: row["command"] ?? "",
    threshold: row["threshold"] ?? "",
    status: row["status"] ?? "",
  }));
}

export function matchesSearch(values: string[], query: string): boolean {
  const normalized = query.trim().toLocaleLowerCase();
  return normalized === "" || values.some((value) => value.toLocaleLowerCase().includes(normalized));
}
