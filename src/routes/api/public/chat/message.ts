import { createFileRoute } from "@tanstack/react-router";

import { cleanChatText } from "@/modules/public-chat/validation";

/**
 * Mensagens do chat público. A sessão é lida apenas do cookie assinado:
 * nenhum conversation_id/user_id enviado pelo navegador é confiável.
 */

async function context(request: Request) {
  const [{ supabaseAdmin }, { readChatSessionCookie, verifyChatSession }] = await Promise.all([
    import("@/integrations/supabase/client.server"),
    import("@/modules/public-chat/tokens.server"),
  ]);
  const session = verifyChatSession(readChatSessionCookie(request));
  return { supabaseAdmin, session };
}

function unauthorized() {
  return Response.json(
    { message: "Sua sessão de chat expirou. Abra o link novamente." },
    { status: 401 },
  );
}

type PublicMessage = {
  id: string;
  sender_type: string;
  content: string;
  media_type: string;
  created_at: string;
};

export const Route = createFileRoute("/api/public/chat/message")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const { supabaseAdmin, session } = await context(request);
        if (!session) return unauthorized();

        const { data, error } = await supabaseAdmin
          .from("messages")
          .select("id,sender_type,content,media_type,created_at")
          .eq("conversation_id", session.conversationId)
          .eq("user_id", session.userId)
          .order("created_at", { ascending: true })
          .limit(120);
        if (error) {
          return Response.json(
            { message: "Não foi possível carregar a conversa." },
            { status: 500 },
          );
        }
        return Response.json({ messages: (data ?? []) as PublicMessage[] });
      },

      POST: async ({ request }: { request: Request }) => {
        const { supabaseAdmin, session } = await context(request);
        if (!session) return unauthorized();

        let payload: unknown;
        try {
          payload = await request.json();
        } catch {
          return Response.json({ message: "Payload inválido." }, { status: 400 });
        }
        const text = cleanChatText(
          payload && typeof payload === "object" && "text" in payload
            ? (payload as { text: unknown }).text
            : null,
        );
        if (!text) {
          return Response.json({ message: "Escreva uma mensagem para enviar." }, { status: 400 });
        }

        const { data: conversation, error: conversationError } = await supabaseAdmin
          .from("conversations")
          .select("id,ai_auto_enabled")
          .eq("id", session.conversationId)
          .eq("user_id", session.userId)
          .maybeSingle();
        if (conversationError || !conversation) return unauthorized();

        const since = new Date(Date.now() - 60_000).toISOString();
        const { count } = await supabaseAdmin
          .from("messages")
          .select("id", { count: "exact", head: true })
          .eq("conversation_id", session.conversationId)
          .eq("sender_type", "customer")
          .gte("created_at", since);
        if ((count ?? 0) >= 12) {
          return Response.json(
            { message: "Muitas mensagens em pouco tempo. Aguarde um instante e tente de novo." },
            { status: 429 },
          );
        }

        const now = new Date().toISOString();
        const { data: inserted, error: insertError } = await supabaseAdmin
          .from("messages")
          .insert({
            conversation_id: session.conversationId,
            user_id: session.userId,
            sender_type: "customer",
            content: text,
            media_type: "text",
            delivery_status: "delivered",
          })
          .select("id")
          .single();
        if (insertError || !inserted) {
          console.error("[public-chat] falha ao gravar mensagem:", insertError);
          return Response.json({ message: "Não foi possível enviar a mensagem." }, { status: 500 });
        }

        await supabaseAdmin
          .from("conversations")
          .update({
            last_message_preview: text.slice(0, 140),
            last_message_at: now,
            unread_count: 0,
          })
          .eq("id", session.conversationId)
          .eq("user_id", session.userId);

        if (!conversation.ai_auto_enabled) {
          return Response.json({
            ok: true,
            reply: null,
            message: "Mensagem enviada. Uma atendente vai responder em breve.",
          });
        }

        try {
          const { generateAndStoreMeellReply } = await import("@/modules/ai/engine.core.server");
          const reply = await generateAndStoreMeellReply(
            supabaseAdmin,
            session.conversationId,
            session.userId,
          );
          return Response.json({
            ok: true,
            reply: String(reply.message["content"] ?? ""),
            needsHumanHandoff: reply.needsHumanHandoff,
            handoffReason: reply.handoffReason,
            pixCard: reply.pixCard ?? null,
          });
        } catch (err) {
          console.error("[public-chat] falha na resposta da IA:", err);
          return Response.json(
            {
              ok: false,
              message: "Não consegui responder agora. Tente novamente em instantes.",
            },
            { status: 502 },
          );
        }
      },
    },
  },
});
