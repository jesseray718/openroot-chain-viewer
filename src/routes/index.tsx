import { useCallback, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ClipboardList,
  FileCheck2,
  FileUp,
  ListChecks,
  LockKeyhole,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { ChainView } from "@/components/openroot/chain-view";
import { ClaimsView } from "@/components/openroot/claims-view";
import { QrScannerDialog } from "@/components/openroot/qr-scanner-dialog";
import { QrShareDialog } from "@/components/openroot/qr-share-dialog";
import { TasksView } from "@/components/openroot/tasks-view";
import { PodInjector } from "@/components/openroot/pod-injector";
import { Button } from "@/components/ui/button";
import {
  createDemoChainText,
  makeChainReference,
  verifyChainText,
  type ChainReference,
  type ChainVerification,
} from "@/lib/chain";
import { parseClaimsTsv, parseTasksTsv, type ClaimRow, type TaskRow } from "@/lib/tabular";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Verify a Chain Locally | OpenRoot Chain Viewer" },
      {
        name: "description",
        content:
          "Verify OpenRoot JSONL records, chained BLAKE2b heads, claims, and task queues entirely on your device. Scan or generate chain-reference QR codes.",
      },
      { property: "og:title", content: "Verify a Chain Locally | OpenRoot Chain Viewer" },
      {
        property: "og:description",
        content: "A zero-trust, local-only viewer for verifiable OpenRoot record chains.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type View = "chain" | "claims" | "tasks";

function Index() {
  const [activeView, setActiveView] = useState<View>("chain");
  const [verification, setVerification] = useState<ChainVerification | null>(null);
  const [chainFileName, setChainFileName] = useState("");
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [claimsFileName, setClaimsFileName] = useState("");
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [tasksFileName, setTasksFileName] = useState("");
  const [reference, setReference] = useState<ChainReference | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const chainInputRef = useRef<HTMLInputElement>(null);
  const claimsInputRef = useRef<HTMLInputElement>(null);
  const tasksInputRef = useRef<HTMLInputElement>(null);

  const loadChainText = useCallback((text: string, fileName: string) => {
    try {
      const result = verifyChainText(text);
      if (result.rows.length === 0) {
        toast.error("No JSONL records found", { description: "Add one JSON object per line and try again." });
        return;
      }
      setVerification(result);
      setChainFileName(fileName);
      setActiveView("chain");
      if (result.intact) toast.success(`${result.rows.length} rows verified locally`);
      else toast.error("Chain integrity broken", { description: `First break: row ${result.firstBrokenIndex + 1}.` });
    } catch (error) {
      toast.error("Could not verify this chain", { description: error instanceof Error ? error.message : "Unknown parsing error" });
    }
  }, []);

  const loadChainFile = useCallback(
    async (file: File) => {
      try {
        loadChainText(await file.text(), file.name);
      } catch {
        toast.error("The selected file could not be read");
      }
    },
    [loadChainText],
  );

  const loadClaimsFile = useCallback(async (file: File) => {
    try {
      const rows = parseClaimsTsv(await file.text());
      setClaims(rows);
      setClaimsFileName(file.name);
      setActiveView("claims");
      toast.success(`${rows.length} claims parsed locally`);
    } catch (error) {
      toast.error("Could not parse claims.tsv", { description: error instanceof Error ? error.message : "Check the TSV header." });
    }
  }, []);

  const loadTasksFile = useCallback(async (file: File) => {
    try {
      const rows = parseTasksTsv(await file.text());
      setTasks(rows);
      setTasksFileName(file.name);
      setActiveView("tasks");
      toast.success(`${rows.length} tasks parsed locally`);
    } catch (error) {
      toast.error("Could not parse task_queue.tsv", { description: error instanceof Error ? error.message : "Check the TSV header." });
    }
  }, []);

  const handleDetected = useCallback((scanned: ChainReference) => {
    setReference(scanned);
    setScannerOpen(false);
    setActiveView("chain");
    toast.success("Chain reference scanned", { description: `${scanned.rows} rows expected. Load the matching JSONL to compare.` });
  }, []);

  const sharePayload = verification?.finalHead
    ? makeChainReference(verification.finalHead, verification.rows.length)
    : "";

  const views: { id: View; label: string; count: number | null }[] = [
    { id: "chain", label: "Chain", count: verification?.rows.length ?? null },
    { id: "claims", label: "Claims", count: claims.length > 0 || claimsFileName ? claims.length : null },
    { id: "tasks", label: "Tasks", count: tasks.length > 0 || tasksFileName ? tasks.length : null },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/35 bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-[0.18em]">OPENROOT</p>
              <p className="mt-0.5 text-[9px] tracking-[0.22em] text-muted-foreground">CHAIN VIEWER</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[9px] font-medium uppercase tracking-[0.14em] text-success">
            <span className="status-pulse h-1.5 w-1.5 rounded-full bg-success" />
            <span className="hidden sm:inline">Local / zero trust</span>
            <span className="sm:hidden">Local only</span>
          </div>
        </div>
      </header>

      <div className="border-b bg-card/35">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <div className="mb-4 flex items-center justify-between gap-3 text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            <span>Public record verifier</span>
            <span>BLAKE2b-256</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button onClick={() => chainInputRef.current?.click()} className="sm:min-w-36">
              <FileUp /> Upload chain
            </Button>
            <Button variant="outline" onClick={() => setScannerOpen(true)} className="sm:min-w-32">
              <ScanLine /> Scan QR
            </Button>
            <Button
              variant={activeView === "claims" ? "secondary" : "outline"}
              onClick={() => {
                setActiveView("claims");
                if (!claimsFileName) claimsInputRef.current?.click();
              }}
            >
              <ClipboardList /> Claims {claimsFileName ? <span className="text-[10px] text-muted-foreground">{claims.length}</span> : null}
            </Button>
            <Button
              variant={activeView === "tasks" ? "secondary" : "outline"}
              onClick={() => {
                setActiveView("tasks");
                if (!tasksFileName) tasksInputRef.current?.click();
              }}
            >
              <ListChecks /> Tasks {tasksFileName ? <span className="text-[10px] text-muted-foreground">{tasks.length}</span> : null}
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <nav className="flex border-b" aria-label="Viewer sections">
          {views.map((view) => (
            <button
              key={view.id}
              type="button"
              onClick={() => setActiveView(view.id)}
              aria-current={activeView === view.id ? "page" : undefined}
              className={cn(
                "relative flex-1 px-3 py-4 text-[10px] font-semibold uppercase tracking-[0.16em] transition-colors sm:flex-none sm:px-6",
                activeView === view.id ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {view.label}
              {view.count !== null ? <span className="ml-2 text-[9px] opacity-70">{view.count}</span> : null}
              {activeView === view.id ? <span className="absolute inset-x-3 bottom-0 h-0.5 bg-primary sm:inset-x-6" /> : null}
            </button>
          ))}
        </nav>

        <main className="py-5 sm:py-7">
          {activeView === "chain" ? (
            <ChainView
              verification={verification}
              fileName={chainFileName}
              reference={reference}
              onFile={(file) => void loadChainFile(file)}
              onDemo={() => loadChainText(createDemoChainText(), "local-demo.jsonl")}
              onShare={() => setShareOpen(true)}
              onPaste={(text) => loadChainText(text, "pasted-chain.jsonl")}
              onClearReference={() => setReference(null)}
            />
          ) : null}
          {activeView === "claims" ? (
            <ClaimsView claims={claims} fileName={claimsFileName} onFile={(file) => void loadClaimsFile(file)} />
          ) : null}
          {activeView === "tasks" ? (
            <TasksView tasks={tasks} fileName={tasksFileName} onFile={(file) => void loadTasksFile(file)} />
          ) : null}
          <PodInjector />
        </main>
      </div>

      <footer className="mx-auto max-w-6xl px-4 pb-8 pt-5 sm:px-6">
        <div className="flex flex-col gap-4 border-t pt-5 text-[10px] leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2">
            <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
            Verification is local. This page never uploads your files.
          </p>
          <span className="flex items-center gap-2 uppercase tracking-widest"><FileCheck2 className="h-3.5 w-3.5" /> No server · No accounts</span>
        </div>
      </footer>

      <input
        ref={chainInputRef}
        type="file"
        accept=".jsonl,.json,application/x-ndjson,application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void loadChainFile(file);
          event.target.value = "";
        }}
      />
      <input
        ref={claimsInputRef}
        type="file"
        accept=".tsv,text/tab-separated-values,text/plain"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void loadClaimsFile(file);
          event.target.value = "";
        }}
      />
      <input
        ref={tasksInputRef}
        type="file"
        accept=".tsv,text/tab-separated-values,text/plain"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void loadTasksFile(file);
          event.target.value = "";
        }}
      />

      <QrScannerDialog open={scannerOpen} onOpenChange={setScannerOpen} onDetected={handleDetected} />
      <QrShareDialog open={shareOpen} onOpenChange={setShareOpen} payload={sharePayload} />
    </div>
  );
}
