declare module "sql.js-fts5" {
  import type { SqlJsStatic } from "sql.js";
  export default function init(config: { wasmBinary: Uint8Array }): Promise<SqlJsStatic>;
}