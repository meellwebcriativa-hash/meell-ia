import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasPixGatewayCredentials, hasPixWebhookSecret } from "./gateway.server";
import { createPixCharge, deliverPixCardViaWhatsApp, updatePixChargeStatus } from "./server";
import type { PixStatus } from "./pix";

export const createPixChargeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { conversationId: string; productId?: string | null; planId?: string | null }) => {
      if (!input?.conversationId) throw new Error("conversationId obrigatório.");
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const result = await createPixCharge(context.supabase, {
      userId: context.userId,
      conversationId: data.conversationId,
      productId: data.productId,
      planId: data.planId,
      source: "operator",
    });
    const delivered = await deliverPixCardViaWhatsApp(
      context.supabase,
      context.userId,
      undefined,
      result.card,
    );
    return {
      chargeId: result.charge.id,
      card: result.card,
      deliveredExternally: delivered.sent,
      deliveryReason: delivered.reason,
    };
  });

export const updatePixChargeStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { chargeId: string; status: PixStatus }) => {
    if (!input?.chargeId) throw new Error("chargeId obrigatório.");
    if (!["pending", "paid", "expired", "refunded", "cancelled"].includes(input.status)) {
      throw new Error("Status de PIX inválido.");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const result = await updatePixChargeStatus(context.supabase, {
      chargeId: data.chargeId,
      userId: context.userId,
      status: data.status,
      source: "admin",
    });
    if (!result.updated) throw new Error(result.error ?? "Não foi possível atualizar a cobrança.");
    return { updated: true, status: result.status };
  });

export const getPixIntegrationStatusFn = createServerFn({ method: "GET" }).handler(() => ({
  gatewayConfigured: hasPixGatewayCredentials(),
  webhookConfigured: hasPixWebhookSecret(),
}));
