/**
 * Registro de venda confirmada, cadastro da cliente e notificação no painel.
 * Só é chamado depois de confirmação financeira real (gateway/webhook/admin).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  getWhatsAppCredentials,
  sendWhatsAppMessage,
  WHATSAPP_CONFIG_SERVICE_KEY,
} from "@/modules/whatsapp/cloud-api";
import type { ReceiptExtraction } from "@/modules/receipts/receipts";

type DbClient = SupabaseClient<Database>;
type PixCharge = Database["public"]["Tables"]["pix_charges"]["Row"];

export const PIX_CONFIRMED_MESSAGE =
  "Pagamento confirmado! 💜 Sua compra foi aprovada com sucesso. Estamos preparando seu acesso e você receberá as orientações para começar a aproveitar seu produto!";

export interface ConfirmedSaleResult {
  saleId: string | null;
  error?: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/** Registra a venda uma única vez por cobrança e cria o alerta "VENDA REALIZADA!". */
export async function registerConfirmedSale(
  supabase: DbClient,
  charge: PixCharge,
  source: "admin" | "gateway" | "system",
): Promise<ConfirmedSaleResult> {
  const paidAt = new Date().toISOString();
  const [{ data: conversation }, { data: plan }, { data: receipt }] = await Promise.all([
    supabase
      .from("conversations")
      .select("*")
      .eq("id", charge.conversation_id)
      .eq("user_id", charge.user_id)
      .maybeSingle(),
    charge.plan_id
      ? supabase
          .from("product_plans")
          .select("signup_url,delivery_message,checkout_url,additional_instructions")
          .eq("id", charge.plan_id)
          .eq("user_id", charge.user_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("payment_receipts")
      .select("id,extraction")
      .eq("charge_id", charge.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const extraction = asRecord(receipt?.extraction) as Partial<ReceiptExtraction>;
  const transactionId =
    String(extraction.transaction_id ?? "").trim() || charge.external_id || charge.id;
  const signupUrl = String(plan?.signup_url ?? plan?.checkout_url ?? "").trim();
  const registrationEmail =
    String(conversation?.customer_email ?? "").trim() || String(conversation?.customer_name ?? "");

  const { data: sale, error: saleError } = await supabase
    .from("sales")
    .upsert(
      {
        user_id: charge.user_id,
        conversation_id: charge.conversation_id,
        charge_id: charge.id,
        receipt_id: receipt?.id ?? null,
        customer_name: conversation?.customer_name ?? charge.customer_name,
        customer_phone: conversation?.customer_phone ?? "",
        customer_email: conversation?.customer_email ?? "",
        product_id: charge.product_id,
        plan_id: charge.plan_id,
        product_name: charge.product_name,
        plan_name: charge.plan_name,
        amount: Number(charge.amount),
        paid_at: charge.paid_at ?? paidAt,
        payment_status: "paid",
        payment_method: "pix",
        transaction_id: transactionId,
        campaign_name: conversation?.campaign_name ?? "",
        ad_name: conversation?.ad_name ?? "",
        flow_name: conversation?.flow_name ?? "",
        registration_email: registrationEmail,
        registration_status: "pending",
        signup_url: signupUrl,
        delivery_message:
          String(plan?.delivery_message ?? "").trim() ||
          String(plan?.additional_instructions ?? "").trim(),
      },
      { onConflict: "user_id,charge_id", ignoreDuplicates: true },
    )
    .select("id")
    .maybeSingle();

  if (saleError) return { saleId: null, error: saleError.message };
  if (!sale) return { saleId: null };

  const payload = {
    saleId: sale.id,
    conversationId: charge.conversation_id,
    chargeId: charge.id,
    customer: {
      name: conversation?.customer_name ?? charge.customer_name,
      phone: conversation?.customer_phone ?? "",
      email: conversation?.customer_email ?? "",
    },
    purchase: {
      product: charge.product_name,
      plan: charge.plan_name,
      amount: Number(charge.amount),
      paidAt: charge.paid_at ?? paidAt,
      status: "paid",
      transactionId,
      confirmationSource: source,
    },
    origin: {
      campaign: conversation?.campaign_name ?? "",
      ad: conversation?.ad_name ?? "",
      flow: conversation?.flow_name ?? "",
    },
    registration: { email: registrationEmail, status: "pending", signupUrl },
  };

  await supabase.from("sale_notifications").insert({
    user_id: charge.user_id,
    sale_id: sale.id,
    kind: "sale_confirmed",
    title: "💰 VENDA REALIZADA!",
    body: `${conversation?.customer_name ?? charge.customer_name} • ${charge.product_name} • R$ ${Number(charge.amount).toFixed(2)}`,
    payload,
  });

  await supabase.from("payment_audit_logs").insert({
    user_id: charge.user_id,
    entity_type: "pix_charge",
    entity_id: charge.id,
    action: "sale_registered",
    actor: source,
    details: { saleId: sale.id, amount: Number(charge.amount), transactionId },
  });

  const confirmationContent = PIX_CONFIRMED_MESSAGE;
  const existing = await supabase
    .from("messages")
    .select("id")
    .eq("conversation_id", charge.conversation_id)
    .eq("user_id", charge.user_id)
    .eq("content", confirmationContent)
    .limit(1)
    .maybeSingle();
  if (!existing.data) {
    await supabase.from("messages").insert({
      conversation_id: charge.conversation_id,
      user_id: charge.user_id,
      sender_type: "ai",
      content: confirmationContent,
      media_type: "text",
      delivery_status: "delivered",
    });

    const credentials = getWhatsAppCredentials();
    const { data: config } = await supabase
      .from("integration_configs")
      .select("endpoint_url")
      .eq("user_id", charge.user_id)
      .eq("service_key", WHATSAPP_CONFIG_SERVICE_KEY)
      .eq("is_enabled", true)
      .maybeSingle();
    if (credentials && config?.endpoint_url && conversation?.channel === "whatsapp") {
      try {
        await sendWhatsAppMessage(credentials, config.endpoint_url, {
          to: conversation.customer_phone,
          type: "text",
          text: { body: confirmationContent },
        });
      } catch (error) {
        await supabase.from("whatsapp_connection_logs").insert({
          user_id: charge.user_id,
          event_type: "pix_confirmation_send_failed",
          status: "error",
          message: error instanceof Error ? error.message : "Falha ao enviar confirmação.",
        });
      }
    }
  }

  return { saleId: sale.id };
}
