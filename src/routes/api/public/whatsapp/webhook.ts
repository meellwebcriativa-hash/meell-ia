import { createFileRoute } from "@tanstack/react-router";
import {
  getWhatsAppCredentials,
  parseWebhookPayload,
  sendWhatsAppMessage,
  verifyWebhookSignatureAsync,
  WHATSAPP_CONFIG_SERVICE_KEY,
  type InboundWhatsAppMessage,
} from "@/modules/whatsapp/cloud-api";
import { deliverPixCardViaWhatsApp } from "@/modules/pix/server";
import { processIncomingReceipt } from "@/modules/receipts/pipeline.server";

/**
 * Webhook real do WhatsApp Business Cloud API.
 *
 * - GET: challenge de verificação exigido pelo Meta (WHATSAPP_VERIFY_TOKEN).
 * - POST: valida HMAC (WHATSAPP_APP_SECRET), resolve o lojista pelo Phone Number ID
 *   cadastrado, persiste a mensagem e responde com a Meell IA via Graph API.
 *
 * Sem credenciais configuradas o endpoint falha fechado (503): nunca reporta
 * uma integração que não existe.
 */

type AdminSupabase = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

async function logEvent(
  supabase: AdminSupabase,
  userId: string,
  eventType: string,
  status: string,
  message: string,
) {
  await supabase.from("whatsapp_connection_logs").insert({
    user_id: userId,
    event_type: eventType,
    status,
    message: message.slice(0, 400),
  });
}

async function resolveOwner(
  supabase: AdminSupabase,
  businessPhoneId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("integration_configs")
    .select("user_id")
    .eq("service_key", WHATSAPP_CONFIG_SERVICE_KEY)
    .eq("endpoint_url", businessPhoneId)
    .eq("is_enabled", true)
    .limit(1)
    .maybeSingle();
  return data?.user_id ?? null;
}

async function findOrCreateConversation(
  supabase: AdminSupabase,
  userId: string,
  message: InboundWhatsAppMessage,
): Promise<string> {
  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("user_id", userId)
    .eq("customer_phone", message.userPhone)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing) return existing.id;

  const { data: created, error } = await supabase
    .from("conversations")
    .insert({
      user_id: userId,
      customer_name: message.customerName || `Cliente ${message.userPhone.slice(-4)}`,
      customer_phone: message.userPhone,
      channel: "whatsapp",
      last_message_at: message.timestamp,
    })
    .select("id")
    .single();
  if (error || !created)
    throw new Error(`Falha ao abrir conversa: ${error?.message ?? "desconhecido"}`);
  return created.id;
}

const MEDIA_LABELS: Record<string, string> = {
  image: "Imagem",
  video: "Vídeo",
  audio: "Áudio",
  document: "Documento",
};

async function handleIncoming(
  supabase: AdminSupabase,
  message: InboundWhatsAppMessage,
  creds: NonNullable<ReturnType<typeof getWhatsAppCredentials>>,
): Promise<void> {
  const userId = await resolveOwner(supabase, message.businessPhoneId);
  if (!userId) {
    console.warn("[whatsapp] mensagem de número não cadastrado:", message.businessPhoneId);
    return;
  }

  const profileRes = await supabase
    .from("profiles")
    .select("ai_enabled")
    .eq("id", userId)
    .maybeSingle();
  const conversationId = await findOrCreateConversation(supabase, userId, message);
  const mediaLabel = MEDIA_LABELS[message.type];
  const content = message.text || (mediaLabel ? `[${mediaLabel} recebido]` : `[${message.type}]`);

  const { data: insertedMessage, error: insertError } = await supabase
    .from("messages")
    .insert({
      conversation_id: conversationId,
      user_id: userId,
      sender_type: "customer",
      content,
      media_type: mediaLabel ? message.type : "text",
      media_path: message.mediaId ?? null,
      media_name: message.mediaName ?? null,
      delivery_status: "delivered",
    })
    .select("id")
    .single();
  if (insertError || !insertedMessage) {
    throw new Error(`Falha ao gravar mensagem: ${insertError?.message ?? "desconhecido"}`);
  }

  await supabase
    .from("conversations")
    .update({
      last_message_preview: content.slice(0, 140),
      last_message_at: message.timestamp,
      unread_count: 0,
      ...(message.customerName ? { customer_name: message.customerName } : {}),
    })
    .eq("id", conversationId)
    .eq("user_id", userId);

  if (profileRes.data?.ai_enabled === false) return;

  if ((message.type === "image" || message.type === "document") && message.mediaId) {
    const receipt = await processIncomingReceipt(supabase, {
      userId,
      conversationId,
      messageId: insertedMessage.id,
      mediaId: message.mediaId,
      fileName: message.mediaName ?? undefined,
      credentials: creds,
      customerPhone: message.userPhone,
      channel: "whatsapp",
    });
    if (receipt.processed || receipt.reason?.includes("cobrança PIX pendente") === false) {
      await logEvent(
        supabase,
        userId,
        receipt.processed ? "pix_receipt_processed" : "pix_receipt_skipped",
        receipt.processed ? "success" : "info",
        `Comprovante: ${receipt.status ?? receipt.reason ?? "sem cobrança pendente"}`,
      );
      return;
    }
  }

  const { generateAndStoreMeellReply } = await import("@/modules/ai/engine.core.server");
  let reply: Awaited<ReturnType<typeof generateAndStoreMeellReply>>;
  try {
    reply = await generateAndStoreMeellReply(supabase, conversationId, userId);
  } catch (err) {
    await logEvent(
      supabase,
      userId,
      "ai_reply_failed",
      "error",
      err instanceof Error ? err.message : "Falha ao gerar resposta",
    );
    return;
  }

  const configRes = await supabase
    .from("integration_configs")
    .select("model_name")
    .eq("user_id", userId)
    .eq("service_key", WHATSAPP_CONFIG_SERVICE_KEY)
    .maybeSingle();
  try {
    const sent = await sendWhatsAppMessage(creds, message.businessPhoneId, {
      to: message.userPhone,
      type: "text",
      text: { body: String(reply.message["content"] ?? "") },
    });
    await logEvent(
      supabase,
      userId,
      "ai_reply_sent",
      "success",
      `Resposta enviada à cliente (${configRes.data?.model_name ?? message.businessPhoneId}). ID ${sent.messageId}`,
    );
  } catch (err) {
    await logEvent(
      supabase,
      userId,
      "send_failed",
      "error",
      err instanceof Error ? err.message : "Falha ao enviar pelo WhatsApp",
    );
  }

  if (reply.pixCard) {
    const delivery = await deliverPixCardViaWhatsApp(
      supabase,
      userId,
      message.businessPhoneId,
      reply.pixCard,
    );
    await logEvent(
      supabase,
      userId,
      delivery.sent ? "pix_card_sent" : "pix_card_send_failed",
      delivery.sent ? "success" : "error",
      delivery.sent
        ? `Cobrança PIX enviada à cliente (${reply.pixCard.productName}).`
        : `Falha ao enviar cobrança PIX: ${delivery.reason ?? "erro desconhecido"}`,
    );
  }
}

export const Route = createFileRoute("/api/public/whatsapp/webhook")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const url = new URL(request.url);
        const expected = process.env["WHATSAPP_VERIFY_TOKEN"]?.trim();
        const received = url.searchParams.get("hub.verify_token");
        if (!expected) {
          return Response.json(
            { configured: false, message: "WHATSAPP_VERIFY_TOKEN não configurado no servidor." },
            { status: 503 },
          );
        }
        if (!received || received !== expected) {
          return Response.json(
            { configured: false, message: "Token de verificação inválido." },
            { status: 403 },
          );
        }
        const challenge = url.searchParams.get("hub.challenge") ?? "";
        return new Response(challenge, {
          status: 200,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      },
      POST: async ({ request }: { request: Request }) => {
        const appSecret = process.env["WHATSAPP_APP_SECRET"]?.trim();
        if (!appSecret) {
          return Response.json(
            { configured: false, message: "WHATSAPP_APP_SECRET não configurado no servidor." },
            { status: 503 },
          );
        }
        const rawBody = await request.text();
        const validSignature = await verifyWebhookSignatureAsync(
          rawBody,
          request.headers.get("x-hub-signature-256"),
          appSecret,
        );
        if (!validSignature) {
          return Response.json(
            { configured: false, message: "Assinatura inválida." },
            { status: 401 },
          );
        }
        const creds = getWhatsAppCredentials();
        if (!creds) {
          return Response.json(
            { configured: false, message: "WHATSAPP_ACCESS_TOKEN não configurado no servidor." },
            { status: 503 },
          );
        }

        let payload: unknown;
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return Response.json({ message: "Payload inválido." }, { status: 400 });
        }
        const messages = parseWebhookPayload(payload);
        if (messages.length === 0) {
          return Response.json({ received: true, messages: 0 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let processed = 0;
        for (const message of messages) {
          try {
            await handleIncoming(supabaseAdmin, message, creds);
            processed += 1;
          } catch (err) {
            console.error("[whatsapp] falha ao processar mensagem:", err);
          }
        }
        return Response.json({ received: true, processed, total: messages.length });
      },
    },
  },
});
