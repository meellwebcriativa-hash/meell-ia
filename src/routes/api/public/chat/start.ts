import { createFileRoute } from "@tanstack/react-router";

import {
  cleanChatText,
  isChatLinkUsable,
  isValidChatToken,
  mergeChatAttribution,
  visitorDisplayName,
  type ChatAttribution,
} from "@/modules/public-chat/validation";

/**
 * Abre uma conversa pública de chat a partir de um link de anúncio.
 * O token é validado pelo hash gravado no banco; nenhum user_id/conversation_id
 * enviado pelo navegador é aceito. A sessão volta em cookie HttpOnly assinado.
 */

interface StartBody {
  token?: unknown;
  name?: unknown;
  utm?: { campaign?: unknown; ad?: unknown; flow?: unknown } | null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function utmFrom(body: StartBody): ChatAttribution {
  return {
    campaign: asString(body.utm?.campaign),
    ad: asString(body.utm?.ad),
    flow: asString(body.utm?.flow),
  };
}

export const Route = createFileRoute("/api/public/chat/start")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        let body: StartBody;
        try {
          body = (await request.json()) as StartBody;
        } catch {
          return Response.json({ message: "Payload inválido." }, { status: 400 });
        }

        if (!isValidChatToken(body.token)) {
          return Response.json(
            { message: "Link inválido. Peça o link novo para a empresa." },
            { status: 400 },
          );
        }

        const [{ supabaseAdmin }, { hashChatToken, createChatSession, chatSessionCookieHeader }] =
          await Promise.all([
            import("@/integrations/supabase/client.server"),
            import("@/modules/public-chat/tokens.server"),
          ]);

        const { data: link, error: linkError } = await supabaseAdmin
          .from("public_chat_links")
          .select("*")
          .eq("token_hash", hashChatToken(body.token))
          .maybeSingle();
        if (linkError) {
          return Response.json(
            {
              message: linkError.message.includes("public_chat_links")
                ? "O chat público ainda não foi ativado. Aplique o SQL docs/public-chat-schema.sql no Supabase."
                : "Não foi possível validar o link agora.",
            },
            { status: 503 },
          );
        }
        if (!link || !isChatLinkUsable(link)) {
          return Response.json(
            { message: "Este link expirou ou foi revogado. Peça um link novo para a empresa." },
            { status: 403 },
          );
        }

        const now = new Date().toISOString();
        await supabaseAdmin
          .from("public_chat_links")
          .update({ uses_count: link.uses_count + 1, last_used_at: now })
          .eq("id", link.id);

        const [profileRes, personalityRes] = await Promise.all([
          supabaseAdmin
            .from("profiles")
            .select("business_name, ai_enabled")
            .eq("id", link.user_id)
            .maybeSingle(),
          supabaseAdmin
            .from("ai_personalities")
            .select("assistant_name, initial_greeting")
            .eq("user_id", link.user_id)
            .maybeSingle(),
        ]);

        const attribution = mergeChatAttribution(link, utmFrom(body));
        const customerName = visitorDisplayName(body.name, body.token);
        const { data: conversation, error: conversationError } = await supabaseAdmin
          .from("conversations")
          .insert({
            user_id: link.user_id,
            customer_name: customerName,
            customer_phone: "",
            channel: "web_chat",
            campaign_name: attribution.campaign_name,
            ad_name: attribution.ad_name,
            flow_name: attribution.flow_name,
            ai_auto_enabled: profileRes.data?.ai_enabled !== false,
            last_message_at: now,
          })
          .select("id")
          .single();
        if (conversationError || !conversation) {
          console.error("[public-chat] falha ao abrir conversa:", conversationError);
          return Response.json(
            { message: "Não foi possível iniciar o atendimento." },
            { status: 500 },
          );
        }

        let greeting = "";
        let needsHumanHandoff = false;
        if (profileRes.data?.ai_enabled !== false) {
          try {
            const { generateAndStoreMeellReply } = await import("@/modules/ai/engine.core.server");
            const reply = await generateAndStoreMeellReply(
              supabaseAdmin,
              conversation.id,
              link.user_id,
            );
            greeting = String(reply.message["content"] ?? "");
            needsHumanHandoff = reply.needsHumanHandoff;
          } catch (err) {
            console.error("[public-chat] falha na saudação da IA:", err);
            const fallback =
              cleanChatText(personalityRes.data?.initial_greeting, 1000) ||
              "Olá! 💜 Como posso ajudar você hoje?";
            const { error: greetingError } = await supabaseAdmin.from("messages").insert({
              conversation_id: conversation.id,
              user_id: link.user_id,
              sender_type: "ai",
              content: fallback,
              media_type: "text",
              delivery_status: "delivered",
            });
            if (greetingError) {
              console.error("[public-chat] falha ao salvar saudação:", greetingError);
            } else {
              greeting = fallback;
            }
          }
        }

        const session = createChatSession({
          conversationId: conversation.id,
          userId: link.user_id,
          linkId: link.id,
        });
        const response = Response.json({
          ok: true,
          businessName: cleanChatText(profileRes.data?.business_name, 120) || "",
          assistantName: cleanChatText(personalityRes.data?.assistant_name, 60) || "Meell IA",
          greeting,
          needsHumanHandoff,
        });
        response.headers.set("Set-Cookie", chatSessionCookieHeader(session.value, request));
        return response;
      },
    },
  },
});
