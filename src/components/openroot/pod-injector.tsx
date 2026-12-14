import { useEffect, useRef, useState } from "react";
import type { SqlJsStatic } from "sql.js";
import { Download, FilePlus2, LoaderCircle, Package, Search, Upload } from "lucide-react";
import { CopyButton } from "./copy-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { duplicates, estimatedPodBytes, manifest, prepareFile, sanitizePodName, sha256, type PodFile } from "@/lib/pod";
import { buildPod, inspectPod, verifyPod, type PodInfo } from "@/lib/pod-database";
import { loadPodEngine } from "@/lib/pod-engine";
import { deliverFile, downloadBlob } from "@/lib/download";

interface LoadedPod { data: Uint8Array; info: PodInfo; hash: string }

export function PodInjector() {
  const [SQL, setSQL] = useState<SqlJsStatic | null>(null);
  const [files, setFiles] = useState<PodFile[]>([]);
  const [name, setName] = useState("knowledge");
  const [paste, setPaste] = useState("");
  const [pairs, setPairs] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [pod, setPod] = useState<LoadedPod | null>(null);
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<number | null>(null);
  const [tab, setTab] = useState("inject");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void loadPodEngine().then((engine) => {
      if (active) setSQL(engine);
    }).catch(() => {
      if (active) setError("The local SQLite engine could not load; reload the page.");
    });
    return () => { active = false; };
  }, []);

  const totalCells = files.reduce((sum, file) => sum + file.cells.length, 0);
  const report = duplicates(files);
  const podName = sanitizePodName(name);

  async function addFiles(incoming: File[]) {
    if (!incoming.length || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setConfirmed(false);
    const prepared: PodFile[] = [];
    let latest: LoadedPod | null = null;
    let issue = "";
    try {
      for (const file of incoming) {
        try {
          const result = await prepareFile(file);
          prepared.push(result.file);
          if (result.file.status === "POD") {
            if (!SQL) { issue = "Wait for SQLite to finish loading, then add the pod again."; continue; }
            try { latest = { data: result.data, info: inspectPod(SQL, result.data), hash: result.file.sha256 }; }
            catch { issue = "This SQLite file is not a valid OpenRoot pod."; }
          }
        } catch { issue = "One file could not be read; the other files were kept."; }
      }
      setFiles((current) => [...current, ...prepared]);
      if (latest) { setPod(latest); setHits(null); }
      setError(issue);
    } finally { busyRef.current = false; setBusy(false); }
  }

  async function build() {
    if (!SQL || !confirmed || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const data = await buildPod(SQL, files, podName, pairs);
      const hash = await sha256(data);
      const info = inspectPod(SQL, data);
      setPod({ data, hash, info });
      setHits(null);
      if (!matchMedia("(pointer: coarse)").matches) {
        downloadBlob(new Blob([new Uint8Array(data)], { type: "application/vnd.sqlite3" }), `${podName}.pod.sqlite3`);
      }
    } catch { setError("The pod could not be built; try fewer or smaller files."); }
    finally { busyRef.current = false; setBusy(false); }
  }

  function verify() {
    if (!SQL || !pod || !term.trim()) return;
    setError("");
    try { setHits(verifyPod(SQL, pod.data, term.trim())); }
    catch { setHits(null); setError("Enter a word or a valid full-text search expression."); }
  }

  return (
    <section className="mt-8 border-t pt-7" aria-labelledby="pod-heading">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="pod-heading" className="flex items-center gap-2 text-sm font-semibold"><Package className="h-4 w-4 text-primary" /> Universal Pod Injector</h2>
        <span className="text-[10px] text-muted-foreground">{SQL ? "SQLite ready · local only" : "Loading local SQLite…"}</span>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Pod tools">
          <TabsTrigger value="inject">Inject</TabsTrigger>
          <TabsTrigger value="verify">Verify</TabsTrigger>
        </TabsList>
        <TabsContent value="inject" className="space-y-5 pt-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <div
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.preventDefault(); void addFiles(Array.from(event.dataTransfer.files)); }}
              className="surface-grid flex min-h-44 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-input bg-card/40 p-5 text-center"
              aria-label="Pod file drop zone"
            >
              <Upload className="h-5 w-5 text-primary" />
              <p className="text-xs text-muted-foreground">Drop files or an existing .pod.sqlite3</p>
              <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><FilePlus2 /> Choose pod files</Button>
              <input ref={input} type="file" multiple className="hidden" aria-label="Pod files" onChange={(event) => {
                void addFiles(Array.from(event.target.files ?? [])); event.target.value = "";
              }} />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="pod-paste" className="text-xs text-muted-foreground">Raw text</label>
              <Textarea id="pod-paste" value={paste} onChange={(event) => setPaste(event.target.value)} rows={4} className="flex-1 text-xs" />
              <Button variant="outline" disabled={busy || !paste.length} onClick={() => {
                void addFiles([new File([paste], "pasted.txt", { type: "text/plain" })]); setPaste("");
              }}><FilePlus2 /> Add pasted text</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <label htmlFor="pod-name" className="text-xs text-muted-foreground">Pod name</label>
              <Input id="pod-name" value={name} disabled={busy} onChange={(event) => { setName(event.target.value); setConfirmed(false); }} />
              <p className="break-all text-[10px] text-muted-foreground">{podName}.pod.sqlite3</p>
            </div>
            <label className="flex items-center gap-2 pb-6 text-xs"><Checkbox checked={pairs} disabled={busy} onCheckedChange={(value) => { setPairs(value === true); setConfirmed(false); }} /> Include pairs index</label>
          </div>
          <section aria-labelledby="pod-preview-heading" className="border-y py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 id="pod-preview-heading" className="text-xs font-semibold uppercase">Preview</h3>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => {
                void deliverFile(new Blob([manifest(files)], { type: "text/plain;charset=utf-8" }), "MANIFEST.sha256");
              }}><Download /> Export manifest</Button>
            </div>
            <p className="my-3 text-xs text-muted-foreground" aria-live="polite">{files.length} files · {totalCells} cells · Estimated pod size: {estimatedPodBytes(files, pairs).toLocaleString()} bytes</p>
            {files.length ? (
              <ul className="divide-y text-xs">
                {files.map((file, index) => (
                  <li key={`${file.sha256}-${index}`} className="py-3">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="min-w-0 break-all font-medium">{file.filepath}</span>
                      <span className={file.status === "SKIPPED_BINARY" ? "text-warning" : "text-muted-foreground"}>{file.status} · {file.cells.length} cells · {file.bytes} bytes</span>
                    </div>
                    <code className="mt-1 block break-all text-[10px] text-muted-foreground">{file.sha256}</code>
                  </li>
                ))}
              </ul>
            ) : <p className="py-3 text-xs text-muted-foreground">No files added.</p>}
            <details className="mt-3 border-t pt-3">
              <summary className="cursor-pointer text-xs font-medium">Duplicates · {report.groups.length} groups</summary>
              <p className="my-3 text-xs leading-6 text-muted-foreground">Unique files: {report.uniqueFiles} · Total files: {report.totalFiles} · Duplicate copies: {report.duplicateCopies} · Wasted bytes: {report.wastedBytes}</p>
              {report.groups.map((group, index) => (
                <div key={index} className="border-t py-3 text-xs">
                  <p>{group.length} copies · {(group.length - 1) * (group[0]?.bytes ?? 0)} wasted bytes</p>
                  <ul className="mt-2 space-y-1 text-muted-foreground">{group.map((file, i) => <li key={i} className="break-all">{file.filepath}</li>)}</ul>
                </div>
              ))}
              {!report.groups.length ? <p className="text-xs text-muted-foreground">No duplicate files.</p> : null}
            </details>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-xs"><Checkbox checked={confirmed} disabled={busy || !files.length} onCheckedChange={(value) => setConfirmed(value === true)} /> I confirm this preview</label>
            <Button disabled={!SQL || !confirmed || busy || !files.length} onClick={() => void build()}>{busy ? <LoaderCircle className="animate-spin" /> : <Package />} Build Pod</Button>
          </div>
        </TabsContent>
        <TabsContent value="verify" className="space-y-4 pt-3">
          <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); verify(); }}>
            <Input aria-label="Pod search term" placeholder="Search term" value={term} onChange={(event) => { setTerm(event.target.value); setHits(null); }} className="min-w-0 flex-1" />
            <Button type="submit" disabled={!SQL || !pod || !term.trim()}><Search /> Verify</Button>
          </form>
          <p className="text-xs text-muted-foreground" role="status">{hits !== null ? `${hits} hits` : pod ? "Ready to verify" : "No pod loaded."}</p>
        </TabsContent>
      </Tabs>
      {error ? <p className="mt-4 text-xs text-destructive" role="alert">{error}</p> : null}
      {pod ? (
        <section className="mt-5 space-y-3 border-t pt-4" aria-label="Loaded pod">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 break-all text-xs font-semibold">{pod.info.pod_name} · {pod.info.cell_count} cells · {pod.info.schema_version}</p>
            <Button variant="outline" size="sm" onClick={() => void deliverFile(new Blob([new Uint8Array(pod.data)], { type: "application/vnd.sqlite3" }), `${sanitizePodName(pod.info.pod_name)}.pod.sqlite3`)}><Download /> Download pod</Button>
          </div>
          <p className="text-[10px] text-muted-foreground">Pod SHA-256 · {pod.data.length.toLocaleString()} bytes</p>
          <div className="flex items-start gap-2"><code className="min-w-0 flex-1 break-all text-[11px] leading-5" data-testid="pod-sha256">{pod.hash}</code><CopyButton value={pod.hash} label="Pod SHA-256" /></div>
        </section>
      ) : null}
    </section>
  );
}