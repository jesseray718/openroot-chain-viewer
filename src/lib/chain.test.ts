import { describe, expect, it } from "vitest";

import {
  canonicalizeRecord,
  chainMatchesReference,
  computeHead,
  computeRecordDigest,
  createDemoChainText,
  makeChainReference,
  parseChainReference,
  verifyChainText,
} from "./chain";

const vector = {
  ts: "2026-01-01T00:00:00Z",
  window: "w1",
  payload_ref: "payloads/a.json",
  payload_sha: "ab12",
  prev_head: "GENESIS",
  note: "hello 世界",
};

describe("OpenRoot canonical chain verification", () => {
  it("matches an independent BLAKE2b-256 vector with sorted keys and literal Unicode", () => {
    expect(canonicalizeRecord(vector)).toBe(
      '{"note":"hello 世界","payload_ref":"payloads/a.json","payload_sha":"ab12","prev_head":"GENESIS","ts":"2026-01-01T00:00:00Z","window":"w1"}',
    );
    const digest = computeRecordDigest(vector);
    expect(digest).toBe("fa8cb635c29c2389371075b87d777cff437f7ddacb78706052fa66019c6ae3c0");
    expect(computeHead("GENESIS", digest)).toBe(
      "98c2e27cc83286add9eb3d5d9e07d681829df911f2997034f33938be0fca7e85",
    );
  });

  it("verifies every row of a correctly linked demo chain", () => {
    const result = verifyChainText(createDemoChainText());
    expect(result.rows).toHaveLength(3);
    expect(result.intact).toBe(true);
    expect(result.firstBrokenIndex).toBe(-1);
    expect(result.finalHead).toMatch(/^[0-9a-f]{64}$/);
  });

  it("marks the exact row where a note is tampered with", () => {
    const records = createDemoChainText().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>);
    records[1]!["note"] = "Changed after attestation";
    const result = verifyChainText(records.map((record) => JSON.stringify(record)).join("\n"));
    expect(result.intact).toBe(false);
    expect(result.firstBrokenIndex).toBe(1);
    expect(result.rows[1]?.digestMatches).toBe(false);
  });

  it("rejects a self-consistent row whose prev_head is disconnected", () => {
    const records = createDemoChainText().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>);
    const second = records[1]!;
    second["prev_head"] = "0".repeat(64);
    second["record_digest"] = computeRecordDigest(second);
    second["head"] = computeHead(second["prev_head"] as string, second["record_digest"] as string);
    const result = verifyChainText(records.map((record) => JSON.stringify(record)).join("\n"));
    expect(result.rows[1]?.headMatches).toBe(true);
    expect(result.rows[1]?.linkMatches).toBe(false);
    expect(result.firstBrokenIndex).toBe(1);
  });

  it("requires GENESIS on the first row", () => {
    const record = { ...vector, record_digest: computeRecordDigest(vector) };
    record.prev_head = "NOT-GENESIS";
    const result = verifyChainText(JSON.stringify(record));
    expect(result.rows[0]?.linkMatches).toBe(false);
  });

  it("turns malformed JSON into a broken row instead of throwing", () => {
    const result = verifyChainText("{not-json}");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.valid).toBe(false);
    expect(result.firstBrokenIndex).toBe(0);
  });
});

describe("OpenRoot QR references", () => {
  it("round-trips the head and exact row count", () => {
    const head = "A".repeat(64);
    const payload = makeChainReference(head, 42);
    expect(payload).toBe(`OPENROOT-CHAIN:${"a".repeat(64)}:42ROWS`);
    expect(parseChainReference(payload)).toEqual({ head: "a".repeat(64), rows: 42 });
  });

  it("rejects malformed references and zero rows", () => {
    expect(parseChainReference("OPENROOT-CHAIN:xyz:2ROWS")).toBeNull();
    expect(parseChainReference(`OPENROOT-CHAIN:${"a".repeat(64)}:0ROWS`)).toBeNull();
  });

  it("does not match a reference when a broken chain retains its final head", () => {
    const records = createDemoChainText().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>);
    const intact = verifyChainText(records.map((record) => JSON.stringify(record)).join("\n"));
    const reference = { head: intact.finalHead, rows: 3 };
    expect(chainMatchesReference(intact, reference)).toBe(true);
    records[1]!["note"] = "Tampered without changing the supplied head";
    const broken = verifyChainText(records.map((record) => JSON.stringify(record)).join("\n"));
    expect(broken.finalHead).toBe(reference.head);
    expect(chainMatchesReference(broken, reference)).toBe(false);
  });
});
