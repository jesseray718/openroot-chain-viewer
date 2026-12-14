import type { SqlJsStatic } from "sql.js";

let engine: Promise<SqlJsStatic> | undefined;

// Called on page hydration, never during file handling. All later work uses the cached engine.
export function loadPodEngine(): Promise<SqlJsStatic> {
  if (typeof window === "undefined") return Promise.reject(new Error("SQLite loads only in your browser."));
  if (!engine) {
    engine = Promise.all([import("sql.js-fts5"), fetch("/wasm/sql-wasm.wasm").then((response) => {
      if (!response.ok) throw new Error("The local SQLite engine could not load; reload the page.");
      return response.arrayBuffer();
    })]).then(([module, bytes]) => module.default({ wasmBinary: new Uint8Array(bytes) }));
    engine = engine.catch((error: unknown) => { engine = undefined; throw error; });
  }
  return engine;
}