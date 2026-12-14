import type { SqlJsStatic } from "sql.js";
import wasmUrl from "sql.js-fts5/dist/sql-wasm.wasm?url";

let engine: Promise<SqlJsStatic> | undefined;

// Called on page hydration, never during file handling. All later work uses the cached engine.
export function loadPodEngine(): Promise<SqlJsStatic> {
  if (!engine) {
    engine = Promise.all([import("sql.js-fts5"), fetch(wasmUrl).then((response) => {
      if (!response.ok) throw new Error("The local SQLite engine could not load; reload the page.");
      return response.arrayBuffer();
    })]).then(([module, bytes]) => module.default({ wasmBinary: new Uint8Array(bytes) }));
    engine = engine.catch((error: unknown) => { engine = undefined; throw error; });
  }
  return engine;
}