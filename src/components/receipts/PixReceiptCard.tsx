import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, FileText, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getSignedMediaUrl, formatBRL } from "@/lib/storage";
import { parsePixReceiptCard } from "@/modules/receipts/receipts";

interface PixReceiptCardProps {
  content: string;
}

const STATUS_TONE: Record<string, string> = {
  receipt_received: "bg-sky-100 text-sky-700",
  analyzing: "bg-amber-100 text-amber-700",
  awaiting_financial_confirmation: "bg-violet-100 text-violet-700",
  confirmed: "bg-emerald-100 text-emerald-700",
  rejected: "bg-rose-100 text-rose-700",
  awaiting_human_review: "bg-orange-100 text-orange-700",
};

export function PixReceiptCard({ content }: PixReceiptCardProps) {
  const receipt = parsePixReceiptCard(content);
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => {
    if (!receipt?.storagePath) return;
    let active = true;
    void getSignedMediaUrl(receipt.storagePath).then((url) => {
      if (active) setPreviewUrl(url);
    });
    return () => {
      active = false;
    };
  }, [receipt?.storagePath]);

  if (!receipt) return null;

  const Icon =
    receipt.status === "confirmed"
      ? CheckCircle2
      : receipt.status === "rejected"
        ? ShieldAlert
        : Clock3;

  return (
    <div className="w-full max-w-[330px] rounded-2xl border border-violet-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Icon className="size-4 text-[var(--brand-pink)]" />
          Comprovante PIX
        </div>
        <Badge className={STATUS_TONE[receipt.status] ?? "bg-muted text-muted-foreground"}>
          {receipt.label}
        </Badge>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{receipt.message}</p>

      {receipt.amount != null && (
        <p className="mt-2 text-lg font-bold text-foreground">{formatBRL(receipt.amount)}</p>
      )}
      {receipt.transactionId && (
        <p className="mt-1 break-all text-[10px] text-muted-foreground">
          Identificador: {receipt.transactionId}
        </p>
      )}

      {previewUrl && (
        <a
          href={previewUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-pink)] underline"
        >
          <FileText className="size-3.5" /> Abrir comprovante
        </a>
      )}

      {receipt.evaluation?.checks?.length ? (
        <ul className="mt-2 space-y-1">
          {receipt.evaluation.checks.map((check) => (
            <li
              key={check.key}
              className={`text-[10px] ${check.ok ? "text-emerald-600" : "text-rose-600"}`}
            >
              {check.ok ? "✓" : "•"} {check.detail}
            </li>
          ))}
        </ul>
      ) : null}

      <p className="mt-2 text-[10px] text-muted-foreground">
        A leitura é apenas apoio. A confirmação financeira é feita pelo gateway ou pela lojista.
      </p>
    </div>
  );
}
