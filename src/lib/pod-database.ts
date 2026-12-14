import type { SqlJsStatic } from "sql.js";
import { sha256, sanitizePodName, wordPairs, type PodFile } from "./pod";

export interface PodInfo {
  pod_name: string;
  cell_count: string;
  schema_version: string;
}

export async function buildPod(SQL: SqlJsStatic, files: PodFile[], name: string, includePairs: boolean): Promise<Uint8Array> {
  const db = new SQL.Database();
  try {
    db.run(`CREATE TABLE cells (
      id INTEGER PRIMARY KEY, filepath TEXT NOT NULL, mtime INTEGER NOT NULL,
      bytes INTEGER NOT NULL, sha256 TEXT NOT NULL, tid TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'fact' CHECK (kind IN ('fact','procedure','param','code','test','correction')),
      text TEXT NOT NULL);
      CREATE VIRTUAL TABLE cell_fts USING fts5(text, content='cells', content_rowid='id');
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);`);
    if (includePairs) db.run("CREATE TABLE pairs (word_a TEXT, word_b TEXT, cell_id INTEGER, count INTEGER);");
    db.run("BEGIN");
    const cellInsert = db.prepare("INSERT INTO cells (filepath,mtime,bytes,sha256,tid,text) VALUES (?,?,?,?,?,?)");
    const pairInsert = includePairs ? db.prepare("INSERT INTO pairs VALUES (?,?,?,?)") : null;
    let count = 0;
    try {
      for (const file of files) {
        if (file.status !== "READY") continue;
        for (const text of file.cells) {
          const tid = `t:${await sha256(`${file.filepath}\0${text}`)}`;
          cellInsert.run([file.filepath, file.mtime, file.bytes, file.sha256, tid, text]);
          count++;
          if (pairInsert) for (const pair of wordPairs(text)) pairInsert.run([pair.a, pair.b, count, pair.count]);
        }
      }
    } finally {
      cellInsert.free();
      pairInsert?.free();
    }
    const meta: Record<string, string> = {
      pod_name: sanitizePodName(name), created_utc: new Date().toISOString(), chunk_rule: "800/150",
      cell_count: String(count), total_bytes: String(files.filter((file) => file.status === "READY").reduce((sum, file) => sum + file.bytes, 0)),
      schema_version: "universal-v1",
    };
    const metaInsert = db.prepare("INSERT INTO meta VALUES (?,?)");
    try { for (const [key, value] of Object.entries(meta)) metaInsert.run([key, value]); }
    finally { metaInsert.free(); }
    db.run("INSERT INTO cell_fts(cell_fts) VALUES ('rebuild'); COMMIT;");
    return new Uint8Array(db.export());
  } finally { db.close(); }
}

export function inspectPod(SQL: SqlJsStatic, data: Uint8Array): PodInfo {
  const db = new SQL.Database(data);
  try {
    const tables = db.exec("SELECT name FROM sqlite_master WHERE name IN ('meta','cells','cell_fts')")[0]?.values ?? [];
    if (tables.length !== 3) throw new Error("This SQLite file is not an OpenRoot pod.");
    const rows = db.exec("SELECT key,value FROM meta WHERE key IN ('pod_name','cell_count','schema_version')")[0]?.values ?? [];
    const meta = Object.fromEntries(rows.map((row) => [String(row[0]), String(row[1])]));
    if (!meta['pod_name'] || !meta['cell_count'] || !meta['schema_version']) throw new Error("This pod is missing its required details.");
    return { pod_name: meta['pod_name'], cell_count: meta['cell_count'], schema_version: meta['schema_version'] };
  } finally { db.close(); }
}

export function verifyPod(SQL: SqlJsStatic, data: Uint8Array, term: string): number {
  const db = new SQL.Database(data);
  try {
    const query = db.prepare("SELECT count(*) FROM cell_fts WHERE cell_fts MATCH ?");
    try {
      query.bind([term]);
      if (!query.step()) return 0;
      return Number(query.get()[0] ?? 0);
    } finally { query.free(); }
  } finally { db.close(); }
}