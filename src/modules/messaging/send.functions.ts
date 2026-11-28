import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  getWhatsAppCredentials,
  sendWhatsAppMessage,
  WHATSAPP_CONFIG_SERVICE_KEY,
} from "@/modules/whatsapp/cloud-api";

export interface SendMessageInput {
  conversationId: string;
  content: string;
  mediaType: "text" | "image" | "video" | "audio" | "document" | "link";
  mediaPath?: string | null;
  mediaUrl?: string | null;
  mediaName?: string | null;
  audioDurationSeconds?: number | null;
}

/**
 * Envio feito pelo atendente humano. Persiste sempre; quando a conversa é do
 * WhatsApp, tenta entrega real pela Cloud API e marca falha se não conseguir.
 */
export const sendOperatorMessageFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SendMessageInput) => {
    if (!input?.conversationId) throw new Error("conversationId obrigatório.");
    if (!input.content?.trim() && !input.mediaPath && !input.mediaUrl) {
      throw new Error("Escreva uma mensagem ou anexe um arquivo/link.");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: conversation, error } = await supabase
      .from("conversations")
      .select("id, customer_phone, channel, customer_name")
      .eq("id", data.conversationId)
      .eq("user_id", userId)
      .single();
    if (error || !conversation) throw new Error("Conversa não encontrada.");

    const { data: message, error: insertError } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversation.id,
        user_id: userId,
        sender_type: "human",
        content: data.content.trim() || `[${data.mediaType}]`,
        media_type: data.mediaType,
        media_path: data.mediaPath ?? null,
        media_url: data.mediaUrl ?? null,
        media_name: data.mediaName ?? null,
        audio_duration_seconds: data.audioDurationSeconds ?? null,
        delivery_status: "sending",
      })
      .select("*")
      .single();
    if (insertError || !message)
      throw new Error(insertError?.message ?? "Falha ao gravar mensagem.");

    await supabase
      .from("conversations")
      .update({
        last_message_preview: message.content.slice(0, 140),
        last_message_at: message.created_at,
        unread_count: 0,
        status: "em_atendimento",
      })
      .eq("id", conversation.id)
      .eq("user_id", userId);

    if (conversation.channel !== "whatsapp") {
      await supabase.from("messages").update({ delivery_status: "delivered" }).eq("id", message.id);
      return { message, deliveredExternally: false };
    }

    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: config } = await supabaseAdmin
        .from("integration_configs")
        .select("endpoint_url, is_enabled")
        .eq("user_id", userId)
        .eq("service_key", WHATSAPP_CONFIG_SERVICE_KEY)
        .maybeSingle();
      const creds = getWhatsAppCredentials();
      if (!config?.is_enabled || !creds)
        throw new Error("WhatsApp não está conectado no servidor.");

      let mediaLink = data.mediaUrl ?? undefined;
      if (data.mediaPath) {
        const { data: signed } = await supabaseAdmin.storage
          .from("meell-media")
          .createSignedUrl(data.mediaPath, 900);
        mediaLink = signed?.signedUrl;
      }

      const isText = data.mediaType === "text" || data.mediaType === "link";
      const body =
        data.mediaType === "link"
          ? `${message.content}\n${data.mediaUrl ?? ""}`.trim()
          : message.content;
      await sendWhatsAppMessage(creds, config.endpoint_url, {
        to: conversation.customer_phone,
        type: isText ? "text" : data.mediaType,
        ...(isText
          ? { text: { body } }
          : {
              media: {
                link: mediaLink,
                caption: message.content,
                filename: data.mediaName ?? undefined,
              },
            }),
      });
      await supabase.from("messages").update({ delivery_status: "sent" }).eq("id", message.id);
      return { message, deliveredExternally: true };
    } catch (err) {
      await supabase.from("messages").update({ delivery_status: "failed" }).eq("id", message.id);
      await supabase.from("whatsapp_connection_logs").insert({
        user_id: userId,
        event_type: "operator_send_failed",
        status: "error",
        message: err instanceof Error ? err.message.slice(0, 400) : "Erro desconhecido",
      });
      throw new Error(err instanceof Error ? err.message : "Falha ao enviar pelo WhatsApp.");
    }
  });
