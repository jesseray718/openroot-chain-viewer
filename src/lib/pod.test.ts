// @vitest-environment node
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import init from "sql.js-fts5";
import type { SqlJsStatic } from "sql.js";
import { chunkText, duplicates, manifest, prepareFile, sanitizePodName, sha256, wordPairs, type PodFile } from "./pod";
import { buildPod, inspectPod, verifyPod } from "./pod-database";

let SQL: SqlJsStatic;
beforeAll(async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  SQL = await init({ wasmBinary: new Uint8Array(readFileSync("node_modules/sql.js-fts5/dist/sql-wasm.wasm")) });
});

async function fixture(name = "a.txt", text = "orchard ".repeat(375)): Promise<PodFile> {
  return (await prepareFile(new File([text], name, { lastModified: 1700000000000 }))).file;
}

describe("pod preparation", () => {
  it("previews four cells for a 3,000-character UTF-8 file", async () => {
    const file = await fixture();
    expect(file.bytes).toBe(3000);
    expect(file.cells).toHaveLength(4);
    expect(file.cells.at(-1)?.endsWith("orchard ")).toBe(true);
  });
  it("creates zero cells for empty files and one for files under 800 characters", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("hello world")).toEqual(["hello world"]);
  });
  it("snaps boundaries to whitespace without dropping words", () => {
    const text = Array.from({ length: 450 }, (_, i) => `w${String(i).padStart(5, "0")} `).join("");
    const chunks = chunkText(text);
    let covered = 0;
    for (const chunk of chunks) {
      const start = text.indexOf(chunk, Math.max(0, covered - 200));
      expect(start).toBeGreaterThanOrEqual(0);
      expect(start).toBeLessThanOrEqual(covered);
      expect(start === 0 || /\s/.test(text[start] ?? "")).toBe(true);
      covered = start + chunk.length;
    }
    expect(covered).toBe(text.length);
  });
  it("skips invalid UTF-8 and control-byte files while retaining their SHA-256", async () => {
    for (const bytes of [new Uint8Array([255, 254]), new Uint8Array([65, 0, 66])]) {
      const result = await prepareFile(new File([bytes], "binary.txt"));
      expect(result.file.status).toBe("SKIPPED_BINARY");
      expect(result.file.cells).toHaveLength(0);
      expect(result.file.sha256).toBe(await sha256(bytes));
    }
  });
  it("computes SHA-256 using the standard known digest", async () => {
    expect(await sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("sanitizes user-supplied pod names", () => {
    expect(sanitizePodName("../my pod!? ")).toBe("my-pod");
    expect(sanitizePodName("!!!")).toBe("knowledge");
  });
});

describe("pod database", () => {
  it("builds and reopens a pod with required metadata and a searchable FTS5 index", async () => {
    const file = await fixture();
    const data = await buildPod(SQL, [file], "test-pod", true);
    expect(inspectPod(SQL, data)).toEqual({ pod_name: "test-pod", cell_count: "4", schema_version: "universal-v1" });
    expect(verifyPod(SQL, data, "orchard")).toBeGreaterThanOrEqual(1);
    expect(verifyPod(SQL, data, "zzzqqq")).toBe(0);
    const uploaded = await prepareFile(new File([new Uint8Array(data)], "test-pod.pod.sqlite3"));
    expect(uploaded.file.status).toBe("POD");
    expect(uploaded.file.sha256).toBe(await sha256(data));
    expect(inspectPod(SQL, uploaded.data).cell_count).toBe("4");
    const db = new SQL.Database(data);
    try {
      const meta = Object.fromEntries((db.exec("SELECT key,value FROM meta")[0]?.values ?? []).map((row) => [row[0], row[1]]));
      expect(meta['chunk_rule']).toBe("800/150");
      expect(meta['total_bytes']).toBe("3000");
      expect(meta['created_utc']).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
      const row = db.exec("SELECT filepath,mtime,bytes,sha256,tid,kind,text FROM cells ORDER BY id LIMIT 1")[0]?.values[0];
      expect(row).toEqual(["a.txt", 1700000000, 3000, file.sha256, `t:${await sha256(`a.txt\0${file.cells[0]}`)}`, "fact", file.cells[0]]);
    } finally { db.close(); }
  });
  it("omits the pairs table when the checkbox is off", async () => {
    const db = new SQL.Database(await buildPod(SQL, [await fixture()], "no-pairs", false));
    try { expect(db.exec("SELECT name FROM sqlite_master WHERE name='pairs'")).toHaveLength(0); }
    finally { db.close(); }
  });
  it("stores adjacent normalized pair counts per cell when enabled", async () => {
    const db = new SQL.Database(await buildPod(SQL, [await fixture("pairs.txt", "Alpha, beta! Alpha beta.")], "pairs", true));
    try { expect(db.exec("SELECT word_a,word_b,cell_id,count FROM pairs WHERE word_a='alpha' AND word_b='beta'")[0]?.values).toEqual([["alpha", "beta", 1, 2]]); }
    finally { db.close(); }
  });
  it("ignores stopwords, short words, and identical-word pairs", () => {
    expect(wordPairs("Alpha, beta! Alpha beta. the cat cat of ox")).toEqual([{ a: "alpha", b: "beta", count: 2 }, { a: "beta", b: "alpha", count: 1 }]);
  });
  it("rejects SQLite files without the required pod tables", () => {
    const db = new SQL.Database();
    try { expect(() => inspectPod(SQL, db.export())).toThrow(); }
    finally { db.close(); }
  });
});

describe("manifest and read-only duplicates", () => {
  it("exports every in-zone entry, including duplicates, sorted in byte order with LF endings", async () => {
    const files = [await fixture("z.txt"), await fixture("a.txt"), await fixture("a.txt", "unique")];
    expect(manifest(files)).toBe(`${files[1]?.sha256}  a.txt\n${files[2]?.sha256}  a.txt\n${files[0]?.sha256}  z.txt\n`);
    expect(manifest([])).toBe("");
  });
  it("exports a binary-only manifest with zero converted cells", async () => {
    const { file } = await prepareFile(new File([new Uint8Array([255])], "raw.bin"));
    expect(file.cells).toHaveLength(0);
    expect(manifest([file])).toBe(`${file.sha256}  raw.bin\n`);
  });
  it("reports two copies and one unique file without modifying files", async () => {
    const files = [await fixture("a.txt"), await fixture("a.txt"), await fixture("b.txt", "unique")];
    const before = structuredClone(files);
    const result = duplicates(files);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]).toHaveLength(2);
    expect(result.uniqueFiles).toBe(2);
    expect(result.totalFiles).toBe(3);
    expect(result.duplicateCopies).toBe(1);
    expect(result.wastedBytes).toBe(3000);
    expect(files).toEqual(before);
  });
});