import { createFileRoute } from "@tanstack/react-router";
import { hasPixWebhookSecret, verifyPixWebhookSignature } from "@/modules/pix/gateway.server";
import { updatePixChargeStatus } from "@/modules/pix/server";
import type { PixStatus } from "@/modules/pix/pix";

/**
 * Webhook genérico de confirmação de PIX dinâmico.
 * Sem segredo configurado, falha fechado (503). Assinatura HMAC é obrigatória.
 */

function pickString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function mapStatus(value: string): PixStatus | null {
  const status = value.toLowerCase();
  if (["paid", "approved", "confirmed", "concluido", "pago"].includes(status)) return "paid";
  if (["expired", "vencido"].includes(status)) return "expired";
  if (["refunded", "reembolsado"].includes(status)) return "refunded";
  if (["cancelled", "canceled", "cancelado"].includes(status)) return "cancelled";
  if (["pending", "pendente", "created"].includes(status)) return "pending";
  return null;
}

function extractEvent(payload: Record<string, unknown>): {
  reference: string;
  status: string;
} | null {
  const data =
    payload["data"] && typeof payload["data"] === "object" && payload["data"] != null
      ? (payload["data"] as Record<string, unknown>)
      : payload;
  const reference =
    pickString(data["external_id"]) ??
    pickString(data["externalId"]) ??
    pickString(data["charge_id"]) ??
    pickString(data["chargeId"]) ??
    pickString(data["id"]) ??
    pickString(payload["external_id"]);
  const status =
    pickString(data["status"]) ??
    pickString(data["payment_status"]) ??
    pickString(payload["status"]);
  if (!reference || !status) return null;
  return { reference, status };
}

export const Route = createFileRoute("/api/public/pix/webhook")({
  server: {
    handlers: {
      GET: async () => {
        return Response.json({
          configured: hasPixWebhookSecret(),
          message: hasPixWebhookSecret()
            ? "Webhook PIX configurado. Envie POST com x-pix-signature-256."
            : "PIX_GATEWAY_WEBHOOK_SECRET não configurado no servidor.",
        });
      },
      POST: async ({ request }: { request: Request }) => {
        const secret = process.env["PIX_GATEWAY_WEBHOOK_SECRET"]?.trim();
        if (!secret) {
          return Response.json(
            {
              configured: false,
              message: "PIX_GATEWAY_WEBHOOK_SECRET não configurado no servidor.",
            },
            { status: 503 },
          );
        }
        const rawBody = await request.text();
        const signature =
          request.headers.get("x-pix-signature-256") ?? request.headers.get("x-hub-signature-256");
        if (!(await verifyPixWebhookSignature(rawBody, signature, secret))) {
          return Response.json(
            { configured: false, message: "Assinatura inválida." },
            { status: 401 },
          );
        }

        let payload: unknown;
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return Response.json({ message: "Payload inválido." }, { status: 400 });
        }
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          return Response.json({ message: "Payload inválido." }, { status: 400 });
        }
        const event = extractEvent(payload as Record<string, unknown>);
        if (!event) {
          return Response.json({ message: "Evento sem identificador ou status." }, { status: 400 });
        }
        const status = mapStatus(event.status);
        if (!status) {
          return Response.json({ received: true, ignored: true, status: event.status });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const byExternal = await supabaseAdmin
          .from("pix_charges")
          .select("id, user_id")
          .eq("external_id", event.reference)
          .maybeSingle();
        const charge = byExternal.data
          ? byExternal.data
          : (
              await supabaseAdmin
                .from("pix_charges")
                .select("id, user_id")
                .eq("id", event.reference)
                .maybeSingle()
            ).data;
        if (!charge) {
          return Response.json({
            received: true,
            ignored: true,
            reason: "cobrança não encontrada",
          });
        }

        const result = await updatePixChargeStatus(supabaseAdmin, {
          chargeId: charge.id,
          userId: charge.user_id,
          status,
          source: "gateway",
          externalId: event.reference,
        });
        if (!result.updated) {
          return Response.json(
            { received: false, error: result.error ?? "falha ao atualizar" },
            { status: 500 },
          );
        }
        return Response.json({ received: true, chargeId: charge.id, status });
      },
    },
  },
});
