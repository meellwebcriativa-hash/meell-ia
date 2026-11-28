import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface SendMessageInput {
  conversationId: string;
  content: string;
  mediaType: "text" | "image" | "video" | "audio" | "document" | "link";
  mediaPath?: string | null;
  mediaUrl?: string | null;
  mediaName?: string | null;
  audioDurationSeconds?: number | null;
}

/** Envio feito pelo atendente humano: persiste a mensagem no atendimento real. */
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
      .select("id")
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

    await supabase.from("messages").update({ delivery_status: "delivered" }).eq("id", message.id);
    return { message };
  });
