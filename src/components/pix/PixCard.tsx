import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Check, CircleCheck, Clock3, Copy, QrCode } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  formatPixBRL,
  formatPixExpiry,
  parsePixCardPayload,
  pixKeyTypeLabel,
  pixStatusLabel,
  type PixCardPayload,
} from "@/modules/pix/pix";

export function PixCard({ content }: { content: string }) {
  const payload = useMemo(() => parsePixCardPayload(content), [content]);
  if (!payload) {
    return <p className="whitespace-pre-wrap break-words">{content}</p>;
  }
  return <PixCardContent payload={payload} />;
}

function PixCardContent({ payload }: { payload: PixCardPayload }) {
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");

  const { data: charge } = useQuery({
    queryKey: ["pix-charge", payload.chargeId],
    enabled: Boolean(payload.chargeId),
    queryFn: async () => {
      const { data } = await supabase
        .from("pix_charges")
        .select("status, paid_at, expires_at")
        .eq("id", payload.chargeId)
        .maybeSingle();
      return data ?? null;
    },
    refetchInterval: payload.status === "pending" ? 8000 : false,
  });

  const status = charge?.status ?? payload.status;
  const paidAt = charge?.paid_at ?? payload.paidAt;
  const expiresAt = charge?.expires_at ?? payload.expiresAt;

  useEffect(() => {
    let active = true;
    if (payload.qrImageUrl || !payload.copyPaste) return;
    QRCode.toDataURL(payload.copyPaste, { width: 320, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [payload.copyPaste, payload.qrImageUrl]);

  async function copy(value: string, kind: "key" | "code") {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const area = document.createElement("textarea");
        area.value = value;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      if (kind === "key") {
        setCopiedKey(true);
        window.setTimeout(() => setCopiedKey(false), 2600);
      } else {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2600);
      }
    } catch {
      // Sem permissão de clipboard: a chave continua selecionável no campo abaixo.
    }
  }

  const qrSrc = payload.qrImageUrl || qrDataUrl;

  return (
    <div className="w-full min-w-[248px] max-w-[330px] rounded-2xl border border-brand-pink/30 bg-background p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
          <QrCode className="size-4" /> Pagamento via PIX
        </div>
        <span
          className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            status === "paid"
              ? "bg-emerald-100 text-emerald-700"
              : status === "pending"
                ? "bg-amber-100 text-amber-700"
                : "bg-muted text-muted-foreground"
          }`}
        >
          {status === "paid" ? <CircleCheck className="size-3" /> : <Clock3 className="size-3" />}
          {pixStatusLabel(String(status))}
        </span>
      </div>

      <div className="mt-2 space-y-0.5">
        <p className="text-sm font-semibold leading-tight">{payload.productName}</p>
        {payload.planName && (
          <p className="text-[11px] text-muted-foreground">Plano: {payload.planName}</p>
        )}
      </div>

      <p className="mt-2 text-center text-2xl font-extrabold tracking-tight text-primary">
        {formatPixBRL(payload.amount)}
      </p>

      {qrSrc ? (
        <div className="mx-auto mt-2 w-fit rounded-xl bg-white p-2">
          <img src={qrSrc} alt="QR Code PIX" className="size-[168px] object-contain" />
        </div>
      ) : null}

      <div className="mt-3 rounded-xl border bg-muted/40 p-2 text-[11px]">
        <p className="text-muted-foreground">Beneficiário</p>
        <p className="font-semibold">{payload.beneficiaryName}</p>
        <p className="mt-1 text-muted-foreground">Chave PIX ({pixKeyTypeLabel(payload.keyType)})</p>
        <p className="break-all font-semibold">{payload.pixKey}</p>
        {payload.bankName && (
          <p className="mt-1 text-muted-foreground">Banco: {payload.bankName}</p>
        )}
      </div>

      <Button
        type="button"
        className="mt-2 w-full text-xs font-bold uppercase tracking-wide"
        onClick={() => copy(payload.pixKey, "key")}
      >
        {copiedKey ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copiedKey ? "Chave PIX copiada com sucesso!" : "Copiar chave PIX"}
      </Button>
      {copiedKey && (
        <p className="mt-1 text-center text-[11px] font-semibold text-emerald-600">
          Chave PIX copiada com sucesso!
        </p>
      )}

      {payload.copyPaste && (
        <div className="mt-2">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">
            PIX Copia e Cola
          </p>
          <p className="mt-0.5 max-h-14 overflow-auto break-all rounded-lg bg-muted p-1.5 font-mono text-[10px]">
            {payload.copyPaste}
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-1 w-full text-[11px]"
            onClick={() => copy(payload.copyPaste, "code")}
          >
            {copiedCode ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copiedCode ? "Código copiado!" : "Copiar código PIX"}
          </Button>
        </div>
      )}

      {payload.instructions && (
        <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
          {payload.instructions}
        </p>
      )}
      {status === "paid" && paidAt && (
        <p className="mt-2 text-[11px] font-semibold text-emerald-600">
          Pagamento confirmado em {new Date(paidAt).toLocaleString("pt-BR")}.
        </p>
      )}
      {status === "pending" && (
        <p className="mt-2 text-[10px] text-muted-foreground">
          Válido até {formatPixExpiry(expiresAt)}. Após pagar, envie o comprovante: a confirmação só
          acontece pelo gateway ou pela lojista.
        </p>
      )}
    </div>
  );
}
