import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, ScanLine } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { parseChainReference, type ChainReference } from "@/lib/chain";

interface DetectedCode {
  rawValue: string;
}

interface DetectorInstance {
  detect(source: CanvasImageSource): Promise<DetectedCode[]>;
}

type DetectorConstructor = new (options?: { formats?: string[] }) => DetectorInstance;

interface QrScannerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (reference: ChainReference) => void;
}

export function QrScannerDialog({ open, onOpenChange, onDetected }: QrScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let animationFrame = 0;
    let stream: MediaStream | null = null;
    let lastScan = 0;
    let detecting = false;
    const canvas = document.createElement("canvas");
    setError("");
    setReady(false);

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera API unavailable");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        const video = videoRef.current;
        if (!active || !video) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        setReady(true);

        const Detector = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
        let detector: DetectorInstance | null = null;
        if (Detector) {
          try {
            detector = new Detector({ formats: ["qr_code"] });
          } catch {
            detector = null;
          }
        }

        const scan = async (now: number) => {
          if (!active) return;
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && now - lastScan > 140 && !detecting) {
            detecting = true;
            lastScan = now;
            try {
              let value = "";
              if (detector) {
                const codes = await detector.detect(video);
                value = codes[0]?.rawValue ?? "";
              } else {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                const context = canvas.getContext("2d", { willReadFrequently: true });
                if (context && canvas.width > 0 && canvas.height > 0) {
                  context.drawImage(video, 0, 0, canvas.width, canvas.height);
                  const image = context.getImageData(0, 0, canvas.width, canvas.height);
                  value = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" })?.data ?? "";
                }
              }
              if (value) {
                const reference = parseChainReference(value);
                if (reference) {
                  active = false;
                  onDetected(reference);
                  return;
                }
                setError("QR detected, but it is not an OpenRoot chain reference.");
              }
            } catch {
              setError("The camera frame could not be read. Try better lighting or upload the JSONL instead.");
            } finally {
              detecting = false;
            }
          }
          if (active) animationFrame = requestAnimationFrame(scan);
        };
        animationFrame = requestAnimationFrame(scan);
      } catch {
        if (active) setError("Camera unavailable. Allow camera access, or close this scanner and upload sessions.jsonl.");
      }
    }

    void start();
    return () => {
      active = false;
      cancelAnimationFrame(animationFrame);
      stream?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [open, onDetected]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-input bg-popover font-mono">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Camera className="h-5 w-5" />
          </div>
          <DialogTitle>Scan chain reference</DialogTitle>
          <DialogDescription className="leading-6">
            Point your camera at an OPENROOT-CHAIN QR. Only the reference is read; verification still needs your local JSONL.
          </DialogDescription>
        </DialogHeader>
        <div className="relative aspect-square overflow-hidden rounded-lg border bg-background">
          <video ref={videoRef} className="h-full w-full object-cover" muted playsInline aria-label="Camera preview" />
          <div className="scan-frame pointer-events-none absolute inset-[18%] rounded-md">
            {ready ? <div className="scan-sweep absolute inset-x-2 top-1/2 h-px bg-primary shadow-sm" /> : null}
          </div>
          {!ready && !error ? (
            <div className="absolute inset-0 flex items-center justify-center bg-background/80 text-xs text-muted-foreground">
              <ScanLine className="mr-2 h-4 w-4 animate-pulse" /> Starting camera…
            </div>
          ) : null}
        </div>
        {error ? <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs leading-5 text-destructive">{error}</p> : null}
        <p className="text-center text-[10px] uppercase tracking-widest text-muted-foreground">Camera frames never leave this device</p>
      </DialogContent>
    </Dialog>
  );
}
