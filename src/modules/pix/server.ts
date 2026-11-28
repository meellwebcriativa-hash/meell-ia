/**
 * Núcleo PIX do Meell IA — somente servidor.
 * Cria cobranças reais (dinâmicas via gateway ou estáticas com BR Code válido),
 * registra o cartão na conversa e confirma pagamentos apenas por gateway/admin.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import QRCode from "qrcode";
import type { Database } from "@/integrations/supabase/types";
import {
  buildPixPayload,
  formatPixBRL,
  isValidPixKey,
  normalizePixKey,
  pixKeyTypeLabel,
  serializePixCardPayload,
  type PixCardPayload,
  type PixStatus,
} from "./pix";
import { createGatewayPixCharge, pixGatewayProviderName } from "./gateway.server";
import { registerConfirmedSale } from "@/modules/sales/sales.server";
import {
  getWhatsAppCredentials,
  sendWhatsAppMessage,
  WHATSAPP_CONFIG_SERVICE_KEY,
} from "@/modules/whatsapp/cloud-api";

type DbClient = SupabaseClient<Database>;

export interface CreatePixChargeInput {
  conversationId: string;
  userId: string;
  productId?: string | null;
  planId?: string | null;
  source?: "ai" | "operator";
}

export interface CreatePixChargeResult {
  charge: Database["public"]["Tables"]["pix_charges"]["Row"];
  card: PixCardPayload;
  message: Database["public"]["Tables"]["messages"]["Row"];
}

/** Cria uma cobrança PIX e registra o cartão dentro da conversa. */
export async function createPixCharge(
  supabase: DbClient,
  input: CreatePixChargeInput,
): Promise<CreatePixChargeResult> {
  const { conversationId, userId, productId, planId, source = "ai" } = input;
  const [conversationRes, configRes, plansRes] = await Promise.all([
    supabase
      .from("conversations")
      .select("*")
      .eq("id", conversationId)
      .eq("user_id", userId)
      .single(),
    supabase.from("pix_configs").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("product_plans").select("*").eq("user_id", userId).eq("is_active", true),
  ]);
  if (conversationRes.error || !conversationRes.data) {
    throw new Error("Conversa não encontrada para criar a cobrança PIX.");
  }
  const conversation = conversationRes.data;
  if (!configRes.data?.is_enabled) {
    throw new Error("Configure e ative o PIX da loja antes de enviar uma cobrança.");
  }
  const config = configRes.data;

  const selectedPlan = planId
    ? (plansRes.data ?? []).find((p) => p.id === planId)
    : productId
      ? (plansRes.data ?? []).find((p) => p.product_id === productId)
      : undefined;
  if (planId && !selectedPlan) {
    throw new Error("Plano PIX não encontrado ou inativo para este produto.");
  }

  let productRes: { data: Database["public"]["Tables"]["products"]["Row"] | null } | null = null;
  if (selectedPlan) {
    productRes = await supabase
      .from("products")
      .select("*")
      .eq("id", selectedPlan.product_id)
      .eq("user_id", userId)
      .maybeSingle();
  } else if (productId) {
    productRes = await supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .eq("user_id", userId)
      .maybeSingle();
  }

  const amount = Number(
    selectedPlan?.promo_price ??
      selectedPlan?.price ??
      productRes?.data?.promo_price ??
      productRes?.data?.price ??
      0,
  );
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Não foi possível determinar o valor do PIX. Cadastre um preço ou um plano.");
  }

  const keyType = selectedPlan?.key_type || config.key_type;
  const rawKey = selectedPlan?.pix_key || config.pix_key;
  const pixKey = normalizePixKey(rawKey, keyType);
  const beneficiaryName = selectedPlan?.beneficiary_name || config.beneficiary_name;
  const city = selectedPlan?.city || config.city;
  const instructions = selectedPlan?.additional_instructions || config.additional_instructions;
  const provider = config.provider === "gateway" ? "gateway" : "static";
  const method = provider === "gateway" ? "dynamic" : "static";

  if (!beneficiaryName.trim()) {
    throw new Error("Informe o nome do beneficiário nas configurações de PIX.");
  }
  if (provider === "static" && !isValidPixKey(keyType, pixKey)) {
    throw new Error(`Chave PIX inválida (${pixKeyTypeLabel(keyType)}).`);
  }

  const chargeId: string = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  const productName = productRes?.data?.name || "Produto";
  const planName = selectedPlan?.name || "";
  const description = instructions || "Pagamento via PIX — Meell IA";

  let copyPaste = "";
  let externalId: string = chargeId;
  let gatewayQr: string | null = null;
  let expiresAt: string | null = null;
  let chargeProvider = provider === "gateway" ? pixGatewayProviderName() : "static";

  if (provider === "gateway") {
    const gateway = await createGatewayPixCharge({
      amount,
      externalId: chargeId,
      productName,
      planName,
      customerName: conversation.customer_name,
      beneficiaryName,
      pixKey,
      keyType,
      description,
    });
    externalId = gateway.externalId || chargeId;
    copyPaste = gateway.copyPaste || "";
    gatewayQr = gateway.qrCode || null;
    expiresAt = gateway.expiresAt ?? null;
    chargeProvider = gateway.provider;
    if (!copyPaste && !gatewayQr) {
      throw new Error("O gateway PIX não devolveu QR Code nem código Copia e Cola.");
    }
    if (!copyPaste && gatewayQr) copyPaste = gatewayQr;
  } else {
    const txid = chargeId.replace(/-/g, "").slice(0, 20).toUpperCase();
    copyPaste = buildPixPayload({
      keyType,
      pixKey,
      beneficiaryName,
      city,
      amount,
      txid,
      description,
    });
  }

  const { data: charge, error: chargeError } = await supabase
    .from("pix_charges")
    .insert({
      id: chargeId,
      user_id: userId,
      conversation_id: conversationId,
      product_id: productRes?.data?.id ?? null,
      plan_id: selectedPlan?.id ?? null,
      product_name: productName,
      plan_name: planName,
      customer_name: conversation.customer_name,
      amount,
      status: "pending",
      method,
      provider: chargeProvider,
      external_id: externalId,
      key_type: keyType,
      pix_key: pixKey,
      beneficiary_name: beneficiaryName,
      bank_name: selectedPlan?.bank_name || config.bank_name,
      city,
      instructions: description,
      copy_paste: copyPaste,
      qr_image_path: null,
      expires_at: expiresAt,
    })
    .select("*")
    .single();
  if (chargeError || !charge) {
    throw new Error(`Erro ao salvar cobrança PIX: ${chargeError?.message ?? "desconhecido"}`);
  }

  const card: PixCardPayload = {
    chargeId: charge.id,
    conversationId,
    productId: productRes?.data?.id ?? null,
    planId: selectedPlan?.id ?? null,
    productName,
    planName,
    amount,
    keyType,
    pixKey,
    beneficiaryName,
    bankName: charge.bank_name,
    city,
    instructions: description,
    copyPaste,
    ...(gatewayQr ? { qrImageUrl: gatewayQr } : {}),
    status: "pending",
    method,
    provider: chargeProvider,
    expiresAt,
    paidAt: null,
    externalId,
  };

  const { data: message, error: messageError } = await supabase
    .from("messages")
    .insert({
      conversation_id: conversationId,
      user_id: userId,
      sender_type: source === "operator" ? "human" : "ai",
      content: serializePixCardPayload(card),
      media_type: "pix",
      media_url: gatewayQr,
      media_name: `PIX — ${productName}${planName ? ` (${planName})` : ""}`,
      delivery_status: "delivered",
    })
    .select("*")
    .single();
  if (messageError || !message) {
    throw new Error(`Erro ao registrar cartão PIX: ${messageError?.message ?? "desconhecido"}`);
  }

  await supabase
    .from("conversations")
    .update({
      last_message_preview: `PIX enviado: ${productName}${planName ? ` — ${planName}` : ""} (${formatPixBRL(amount)})`,
      last_message_at: message.created_at,
      potential_value: amount,
      interested_product_id: productRes?.data?.id ?? conversation.interested_product_id,
    })
    .eq("id", conversationId)
    .eq("user_id", userId);

  return { charge, card, message };
}

/** Envia o cartão PIX por WhatsApp real (texto sempre + QR quando possível). */
export async function deliverPixCardViaWhatsApp(
  supabase: DbClient,
  userId: string,
  businessPhoneId: string | undefined,
  card: PixCardPayload,
): Promise<{ sent: boolean; reason?: string }> {
  const creds = getWhatsAppCredentials();
  if (!creds) return { sent: false, reason: "Credenciais do WhatsApp não configuradas." };

  let phoneId = businessPhoneId;
  if (!phoneId) {
    const configRes = await supabase
      .from("integration_configs")
      .select("endpoint_url")
      .eq("user_id", userId)
      .eq("service_key", WHATSAPP_CONFIG_SERVICE_KEY)
      .maybeSingle();
    phoneId = configRes.data?.endpoint_url || undefined;
  }
  if (!phoneId) return { sent: false, reason: "Número do WhatsApp não conectado." };

  const convRes = await supabase
    .from("conversations")
    .select("customer_phone")
    .eq("id", card.conversationId)
    .eq("user_id", userId)
    .maybeSingle();
  const to = convRes.data?.customer_phone?.replace(/\D/g, "");
  if (!to) return { sent: false, reason: "Telefone da cliente não cadastrado." };

  const lines = [
    `💜 *Pagamento via PIX* — ${card.productName}${card.planName ? ` · ${card.planName}` : ""}`,
    `Valor: *${formatPixBRL(card.amount)}*`,
    `Beneficiário: ${card.beneficiaryName}`,
    `Chave PIX (${pixKeyTypeLabel(card.keyType)}): *${card.pixKey}*`,
    card.bankName ? `Banco: ${card.bankName}` : "",
    card.instructions ? `Instruções: ${card.instructions}` : "",
    "",
    "Copie a chave acima, pague no app do seu banco e envie o comprovante por aqui. Só confirmamos o pedido após a confirmação real do pagamento.",
  ].filter((line) => line !== "");

  try {
    await sendWhatsAppMessage(creds, phoneId, {
      to,
      type: "text",
      text: { body: lines.join("\n"), preview_url: true },
    });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let qrUrl = card.qrImageUrl ?? "";
    if (!qrUrl) {
      const png = await QRCode.toBuffer(card.copyPaste, {
        type: "png",
        width: 512,
        margin: 1,
      });
      const path = `${userId}/pix/${card.chargeId}.png`;
      const upload = await supabaseAdmin.storage
        .from("meell-media")
        .upload(path, png, { contentType: "image/png", upsert: true });
      if (!upload.error) {
        const signed = await supabaseAdmin.storage
          .from("meell-media")
          .createSignedUrl(path, 60 * 60);
        qrUrl = signed.data?.signedUrl ?? "";
        if (qrUrl) {
          await supabase
            .from("pix_charges")
            .update({ qr_image_path: path })
            .eq("id", card.chargeId)
            .eq("user_id", userId);
        }
      }
    }
    if (qrUrl) {
      try {
        await sendWhatsAppMessage(creds, phoneId, {
          to,
          type: "image",
          media: { link: qrUrl, caption: "QR Code PIX — escaneie no app do seu banco." },
        });
      } catch {
        // O texto com a chave já foi entregue; a falha do QR não invalida o envio.
      }
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : "Falha ao enviar PIX." };
  }
}

export interface UpdatePixChargeStatusInput {
  chargeId: string;
  userId?: string | null;
  status: PixStatus;
  source: "admin" | "gateway" | "system";
  externalId?: string | null;
}

/** Confirma/cancela uma cobrança. Nunca é chamado só porque a cliente disse "paguei". */
export async function updatePixChargeStatus(
  supabase: DbClient,
  input: UpdatePixChargeStatusInput,
): Promise<{ updated: boolean; status?: PixStatus; error?: string }> {
  let query = supabase.from("pix_charges").select("*").eq("id", input.chargeId);
  if (input.userId) query = query.eq("user_id", input.userId);
  const { data: charge, error: findError } = await query.maybeSingle();
  if (findError) return { updated: false, error: findError.message };
  if (!charge) return { updated: false, error: "Cobrança PIX não encontrada." };

  const paidAt = input.status === "paid" ? new Date().toISOString() : null;
  const { error: updateError } = await supabase
    .from("pix_charges")
    .update({
      status: input.status,
      paid_at: paidAt,
      confirmation_source: input.status === "paid" ? input.source : "",
      ...(input.externalId ? { external_id: input.externalId } : {}),
    })
    .eq("id", charge.id)
    .eq("user_id", charge.user_id);
  if (updateError) return { updated: false, error: updateError.message };

  if (input.status === "paid") {
    const { data: conversation } = await supabase
      .from("conversations")
      .select("sale_closed")
      .eq("id", charge.conversation_id)
      .eq("user_id", charge.user_id)
      .maybeSingle();

    if (!conversation?.sale_closed) {
      await supabase
        .from("conversations")
        .update({
          sale_closed: true,
          sale_value: Number(charge.amount),
          sale_closed_at: paidAt,
          status: "finalizada",
          funnel_stage: "venda_concluida",
          potential_value: Number(charge.amount),
        })
        .eq("id", charge.conversation_id)
        .eq("user_id", charge.user_id);
    }

    const statusContent = `PIX confirmado (${input.source}): ${charge.id}`;
    const existing = await supabase
      .from("messages")
      .select("id")
      .eq("conversation_id", charge.conversation_id)
      .eq("user_id", charge.user_id)
      .eq("media_type", "pix_status")
      .eq("content", statusContent)
      .limit(1)
      .maybeSingle();
    if (!existing.data) {
      await supabase.from("messages").insert({
        conversation_id: charge.conversation_id,
        user_id: charge.user_id,
        sender_type: "ai",
        content: statusContent,
        media_type: "pix_status",
        delivery_status: "delivered",
      });
    }

    await supabase
      .from("pix_charges")
      .update({ receipt_status: "confirmed", confirmed_by: input.source })
      .eq("id", charge.id)
      .eq("user_id", charge.user_id);

    await registerConfirmedSale(
      supabase,
      { ...charge, status: "paid", paid_at: paidAt, confirmation_source: input.source },
      input.source,
    );
  }

  return { updated: true, status: input.status };
}
