import { describe, expect, it } from "vitest";

import { matchesSearch, parseClaimsTsv, parseTasksTsv } from "./tabular";

describe("TSV inputs", () => {
  it("parses claims by their header names and keeps every evidence label", () => {
    const rows = parseClaimsTsv(
      "label\tclaim\tidentifier\tcomponent\tprior_grade\nSEEN\tDigest recomputed\tdigest.ts\tverifier\tA\nNOT SHOWN\tExternal audit\taudit-01\tprocess\tN/A",
    );
    expect(rows).toEqual([
      { label: "SEEN", claim: "Digest recomputed", identifier: "digest.ts", component: "verifier", prior_grade: "A" },
      { label: "NOT SHOWN", claim: "External audit", identifier: "audit-01", component: "process", prior_grade: "N/A" },
    ]);
  });

  it("parses task commands containing spaces without splitting them", () => {
    const rows = parseTasksTsv("id\tcommand\tthreshold\tstatus\nT-01\tbun run verify --all\t0 failures\tREADY");
    expect(rows[0]).toEqual({ id: "T-01", command: "bun run verify --all", threshold: "0 failures", status: "READY" });
  });

  it("reports missing required columns", () => {
    expect(() => parseTasksTsv("id\tstatus\nT-01\tREADY")).toThrow("Missing TSV columns: command, threshold");
  });

  it("searches case-insensitively across supplied text", () => {
    expect(matchesSearch(["Digest", "OPERATOR-REPORTED"], "operator")).toBe(true);
    expect(matchesSearch(["Digest", "SEEN"], "missing")).toBe(false);
  });
});
