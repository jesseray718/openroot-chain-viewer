import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, QrCode } from "lucide-react";

import { CopyButton } from "@/components/openroot/copy-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface QrShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payload: string;
}

export function QrShareDialog({ open, onOpenChange, payload }: QrShareDialogProps) {
  const [imageUrl, setImageUrl] = useState("");

  useEffect(() => {
    if (!open || !payload) return;
    let active = true;
    void QRCode.toDataURL(payload, { width: 640, margin: 2, errorCorrectionLevel: "M" }).then((url) => {
      if (active) setImageUrl(url);
    });
    return () => {
      active = false;
    };
  }, [open, payload]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-input bg-popover font-mono">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
            <QrCode className="h-5 w-5" />
          </div>
          <DialogTitle>Share chain reference</DialogTitle>
          <DialogDescription className="leading-6">
            Scan this state reference, then load the matching JSONL locally to compare it.
          </DialogDescription>
        </DialogHeader>
        <div className="mx-auto w-full max-w-72 rounded-lg bg-primary-foreground p-3">
          {imageUrl ? <img src={imageUrl} alt="QR code containing this OpenRoot chain reference" className="w-full" /> : null}
        </div>
        <div className="flex items-start gap-1 rounded-md border bg-background p-2 pl-3">
          <code className="min-w-0 flex-1 break-all text-[11px] leading-5 text-muted-foreground">{payload}</code>
          <CopyButton value={payload} label="Chain reference" />
        </div>
        {imageUrl ? (
          <Button asChild variant="outline">
            <a href={imageUrl} download="openroot-chain-reference.png">
              <Download /> Download QR
            </a>
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
