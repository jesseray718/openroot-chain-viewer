import { blake2b } from "blakejs";

export const GENESIS_HEAD = "GENESIS";

export interface OpenRootRecord extends Record<string, unknown> {
  ts: string | number;
  window: string;
  payload_ref: string;
  payload_sha: string;
  prev_head: string;
  note: string;
  record_digest: string;
  head: string;
}

export interface VerifiedRow {
  sourceLine: number;
  record: OpenRootRecord | null;
  computedDigest: string;
  computedHead: string;
  digestMatches: boolean;
  headMatches: boolean;
  linkMatches: boolean;
  valid: boolean;
  errors: string[];
}

export interface ChainVerification {
  rows: VerifiedRow[];
  intact: boolean;
  firstBrokenIndex: number;
  finalHead: string;
}

export interface ChainReference {
  head: string;
  rows: number;
}

const requiredStringFields = [
  "window",
  "payload_ref",
  "payload_sha",
  "prev_head",
  "note",
  "record_digest",
  "head",
] as const;

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson);
  if (value !== null && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) sorted[key] = sortJson(source[key]);
    return sorted;
  }
  return value;
}

/** JSON.stringify with recursively sorted keys, compact separators, and unescaped Unicode. */
export function canonicalizeRecord(record: Record<string, unknown>): string {
  const canonical: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    if (key !== "record_digest" && key !== "head") canonical[key] = sortJson(record[key]);
  }
  return JSON.stringify(canonical);
}

export function blake2b256Hex(value: string): string {
  // blakejs UTF-8 encodes strings internally; passing the string also avoids cross-realm Uint8Array checks in tests.
  const bytes = blake2b(value, undefined, 32);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function computeRecordDigest(record: Record<string, unknown>): string {
  return blake2b256Hex(canonicalizeRecord(record));
}

export function computeHead(prevHead: string, recordDigest: string): string {
  return blake2b256Hex(`${prevHead}${recordDigest}`);
}

function asOpenRootRecord(value: unknown): { record: OpenRootRecord | null; errors: string[] } {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return { record: null, errors: ["Row must be a JSON object"] };
  }

  const record = value as Record<string, unknown>;
  const invalid: string[] = [];
  if (typeof record["ts"] !== "string" && typeof record["ts"] !== "number") invalid.push("ts");
  for (const field of requiredStringFields) {
    if (typeof record[field] !== "string") invalid.push(field);
  }
  if (invalid.length > 0) {
    return { record: null, errors: [`Missing or non-text fields: ${invalid.join(", ")}`] };
  }
  return { record: record as OpenRootRecord, errors: [] };
}

function equalHex(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

export function verifyChainText(text: string): ChainVerification {
  const rows: VerifiedRow[] = [];
  let previousRecord: OpenRootRecord | null = null;

  for (const [lineIndex, line] of text.split(/\r?\n/).entries()) {
    if (line.trim() === "") continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch (error) {
      rows.push({
        sourceLine: lineIndex + 1,
        record: null,
        computedDigest: "",
        computedHead: "",
        digestMatches: false,
        headMatches: false,
        linkMatches: false,
        valid: false,
        errors: [`Invalid JSON: ${error instanceof Error ? error.message : "parse error"}`],
      });
      previousRecord = null;
      continue;
    }

    const { record, errors: schemaErrors } = asOpenRootRecord(parsed);
    if (!record) {
      rows.push({
        sourceLine: lineIndex + 1,
        record: null,
        computedDigest: "",
        computedHead: "",
        digestMatches: false,
        headMatches: false,
        linkMatches: false,
        valid: false,
        errors: schemaErrors,
      });
      previousRecord = null;
      continue;
    }

    const computedDigest = computeRecordDigest(record);
    const computedHead = computeHead(record.prev_head, computedDigest);
    const digestMatches = equalHex(record.record_digest, computedDigest);
    const headMatches = equalHex(record.head, computedHead);
    const linkMatches = previousRecord
      ? equalHex(record.prev_head, previousRecord.head)
      : rows.length === 0
        ? record.prev_head === GENESIS_HEAD
        : false;
    const errors: string[] = [];
    if (!digestMatches) errors.push("Record digest does not match the canonical record");
    if (!headMatches) errors.push("Head does not match BLAKE2b(prev_head + record_digest)");
    if (!linkMatches) {
      errors.push(rows.length === 0 ? "First row must use GENESIS" : "prev_head breaks the preceding link");
    }

    rows.push({
      sourceLine: lineIndex + 1,
      record,
      computedDigest,
      computedHead,
      digestMatches,
      headMatches,
      linkMatches,
      valid: errors.length === 0,
      errors,
    });
    previousRecord = record;
  }

  const firstBrokenIndex = rows.findIndex((row) => !row.valid);
  const finalRecord = rows.at(-1)?.record;
  return {
    rows,
    intact: rows.length > 0 && firstBrokenIndex === -1,
    firstBrokenIndex,
    finalHead: finalRecord?.head ?? "",
  };
}

export function makeChainReference(head: string, rows: number): string {
  return `OPENROOT-CHAIN:${head.toLowerCase()}:${rows}ROWS`;
}

export function parseChainReference(payload: string): ChainReference | null {
  const match = /^OPENROOT-CHAIN:([0-9a-fA-F]{64}):(\d+)ROWS$/.exec(payload.trim());
  if (!match || !match[1] || !match[2]) return null;
  const rows = Number(match[2]);
  if (!Number.isSafeInteger(rows) || rows < 1) return null;
  return { head: match[1].toLowerCase(), rows };
}

export function chainMatchesReference(verification: ChainVerification, reference: ChainReference): boolean {
  return (
    verification.intact &&
    verification.rows.length === reference.rows &&
    verification.finalHead.toLowerCase() === reference.head.toLowerCase()
  );
}

export function shortHash(value: string, leading = 10, trailing = 8): string {
  if (value.length <= leading + trailing + 1) return value;
  return `${value.slice(0, leading)}…${value.slice(-trailing)}`;
}

/** A deterministic, genuinely signed-by-hash example for trying the verifier without a file. */
export function createDemoChainText(): string {
  const entries = [
    {
      ts: "2026-12-01T09:00:00Z",
      window: "bootstrap / 001",
      payload_ref: "manifests/bootstrap.json",
      payload_sha: "7c4a8d09ca3762af61e59520943dc26494f8941b",
      note: "Genesis folder manifest captured",
    },
    {
      ts: "2026-12-01T09:15:00Z",
      window: "attestation / 002",
      payload_ref: "results/unit-tests.json",
      payload_sha: "2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
      note: "Local test results committed to the chain",
    },
    {
      ts: "2026-12-01T09:30:00Z",
      window: "review / 003",
      payload_ref: "manifests/reviewed-files.json",
      payload_sha: "fcde2b2edba56bf408601fb721fe9b5c338d10ee429ea04fae5511b68fbf8fb9",
      note: "Operator review window closed",
    },
  ];

  let previousHead = GENESIS_HEAD;
  const records = entries.map((entry) => {
    const base: Record<string, unknown> = { ...entry, prev_head: previousHead };
    const recordDigest = computeRecordDigest(base);
    const head = computeHead(previousHead, recordDigest);
    previousHead = head;
    return { ...base, record_digest: recordDigest, head };
  });
  return records.map((record) => JSON.stringify(record)).join("\n");
}
