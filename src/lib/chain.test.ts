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

describe("Live OpenRoot sessions.jsonl boundary vectors", () => {
  it("matches the first (GENESIS) row digest and head", () => {
    const firstRow = {
      ts: "2026-12-10T06:32:10Z",
      window: "perplexity-20261210T031725Z",
      payload_ref: "/home/jesse/openroot-vault/inbox/perplexity-20261210T031725Z/",
      payload_sha: "13f0199ce121989fee33f5dcf8503d416b96ad47048cbdd981344492e17ca9c3",
      prev_head: "GENESIS",
      note: "retroactive intake seal",
      record_digest: "02ebad2511b9fd823211eab48f1b7d38f479151a173bdfa440d217edac652ac5",
      head: "e4afe3c14a8cfec158c435837a458012a8b8519ed4c8b7833f354e8fef11c6da",
    };

    const digest = computeRecordDigest(firstRow);
    expect(digest).toBe(firstRow.record_digest);
    expect(computeHead(firstRow.prev_head, digest)).toBe(firstRow.head);
  });

  it("matches the latest (row 11) row digest and head", () => {
    const lastRow = {
      ts: "2026-12-10T12:12:19Z",
      window: "obsidian-map",
      payload_ref: "/home/jesse/openroot-vault/inbox/obsidian-map-20261210T121027Z",
      payload_sha: "8ef17fb7b63a43721d30bb085a740949b639cbf6f613dfb52f0711f7a6ea86b2",
      prev_head: "6051c3d963dbca93b56b552843281f778ed1e680a2b3b2d641ff35e5f66f3119",
      note: "Obsidian vault map consolidation",
      record_digest: "c4d6826da27003546ec68f28c5f42effb20b136823cab78df6c49e7a90fab10a",
      head: "bdc34af55764b13463980a476d644bd9aa13e4201c1bd5ad5e1a100670231f16",
    };

    const digest = computeRecordDigest(lastRow);
    expect(digest).toBe(lastRow.record_digest);
    expect(computeHead(lastRow.prev_head, digest)).toBe(lastRow.head);
  });
});
