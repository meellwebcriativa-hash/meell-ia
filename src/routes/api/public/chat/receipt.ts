import { createFileRoute } from "@tanstack/react-router";

/**
 * Envio de comprovante PIX pelo chat público.
 * A sessão vem apenas do cookie assinado; o arquivo nunca é confiável para
 * aprovar a venda — quem confirma é o gateway financeiro ou o painel.
 */

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

async function context(request: Request) {
  const [{ supabaseAdmin }, { readChatSessionCookie, verifyChatSession }] = await Promise.all([
    import("@/integrations/supabase/client.server"),
    import("@/modules/public-chat/tokens.server"),
  ]);
  return { supabaseAdmin, session: verifyChatSession(readChatSessionCookie(request)) };
}

function unauthorized() {
  return Response.json(
    { message: "Sua sessão de chat expirou. Abra o link novamente." },
    { status: 401 },
  );
}

export const Route = createFileRoute("/api/public/chat/receipt")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const { supabaseAdmin, session } = await context(request);
        if (!session) return unauthorized();

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return Response.json({ message: "Arquivo inválido." }, { status: 400 });
        }
        const file = form.get("file");
        if (!(file instanceof File) || file.size === 0) {
          return Response.json({ message: "Escolha o comprovante para enviar." }, { status: 400 });
        }
        if (file.size > MAX_RECEIPT_BYTES) {
          return Response.json({ message: "O comprovante deve ter até 10 MB." }, { status: 400 });
        }

        const fileName = file.name.slice(0, 180) || "comprovante";
        const mimeType = file.type || "application/octet-stream";
        const bytes = new Uint8Array(await file.arrayBuffer());

        const { data: conversation, error: conversationError } = await supabaseAdmin
          .from("conversations")
          .select("id")
          .eq("id", session.conversationId)
          .eq("user_id", session.userId)
          .maybeSingle();
        if (conversationError || !conversation) return unauthorized();

        const { data: message, error: insertError } = await supabaseAdmin
          .from("messages")
          .insert({
            conversation_id: session.conversationId,
            user_id: session.userId,
            sender_type: "customer",
            content: `Comprovante PIX: ${fileName}`,
            media_type: mimeType.startsWith("image/") ? "image" : "document",
            media_name: fileName,
            delivery_status: "delivered",
          })
          .select("id")
          .single();
        if (insertError || !message) {
          console.error("[public-chat] falha ao registrar comprovante:", insertError);
          return Response.json(
            { message: "Não foi possível enviar o comprovante. Tente novamente." },
            { status: 500 },
          );
        }

        const { processIncomingReceipt } = await import("@/modules/receipts/pipeline.server");
        const result = await processIncomingReceipt(supabaseAdmin, {
          userId: session.userId,
          conversationId: session.conversationId,
          messageId: message.id,
          bytes,
          mimeType,
          fileName,
        });

        await supabaseAdmin
          .from("conversations")
          .update({
            last_message_preview: `Comprovante PIX: ${fileName}`.slice(0, 140),
            last_message_at: new Date().toISOString(),
            unread_count: 0,
          })
          .eq("id", session.conversationId)
          .eq("user_id", session.userId);

        if (!result.processed) {
          return Response.json(
            { ok: false, message: result.reason ?? "Não foi possível processar o comprovante." },
            { status: 400 },
          );
        }

        return Response.json({
          ok: true,
          status: result.status ?? null,
          message:
            "Comprovante enviado! Estamos verificando e você receberá o resultado por aqui. 💜",
        });
      },
    },
  },
});
