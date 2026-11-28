import { createServerFn } from "@tanstack/react-start";
import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateAndStoreMeellReply } from "./engine.core.server";

interface AIOutputBlock {
  type?: string;
  content?: Array<{ type?: string; text?: string }>;
}

function extractResponseText(output: unknown): string {
  if (!Array.isArray(output)) return "";
  const parts: string[] = [];
  for (const item of output as AIOutputBlock[]) {
    if (item?.type === "message" && Array.isArray(item.content)) {
      for (const block of item.content) {
        if (block?.type === "output_text" && typeof block.text === "string") {
          parts.push(block.text);
        }
      }
    }
  }
  return parts.join("\n").trim();
}

export const generateMeellReplyFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string }) => {
    if (!input?.conversationId || typeof input.conversationId !== "string") {
      throw new Error("conversationId inválido.");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    return generateAndStoreMeellReply(context.supabase, data.conversationId, context.userId);
  });

export const analyzeConversationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string }) => {
    if (!input?.conversationId) throw new Error("conversationId obrigatório.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const [convRes, msgsRes, productsRes] = await Promise.all([
      supabase
        .from("conversations")
        .select("customer_name, funnel_stage, interest_summary, notes, potential_value")
        .eq("id", data.conversationId)
        .eq("user_id", userId)
        .single(),
      supabase
        .from("messages")
        .select("sender_type, content, created_at")
        .eq("conversation_id", data.conversationId)
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(40),
      supabase
        .from("products")
        .select("name, price, promo_price")
        .eq("user_id", userId)
        .eq("is_active", true)
        .limit(20),
    ]);

    if (convRes.error || !convRes.data) {
      throw new Error("Conversa não encontrada.");
    }

    const transcript = (msgsRes.data ?? [])
      .map(
        (m: { sender_type: string; content: string }) =>
          `${m.sender_type === "customer" ? "Cliente" : "Atendimento"}: ${m.content}`,
      )
      .join("\n");

    if (!transcript.trim()) {
      return {
        summary: `Conversa recém-criada com ${convRes.data.customer_name}. Ainda não há mensagens trocadas.`,
        suggestions: [
          "Enviar saudação acolhedora e perguntar qual objetivo a cliente deseja alcançar hoje.",
          "Vincular um script de atendimento ativo para conduzir a conversa em etapas.",
        ],
      };
    }

    const catalogNames = (productsRes.data ?? []).map((p: { name: string }) => p.name).join(", ");

    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "Você é a copiloto comercial da Meell IA. Analise o histórico real da conversa e gere um resumo objetivo em português do Brasil (máx 2 frases) e 3 sugestões práticas de próxima abordagem de vendas consultiva, sem inventar preços ou promessas.",
        input: [
          {
            role: "user",
            content: `Cliente: ${convRes.data.customer_name}\nEtapa atual: ${convRes.data.funnel_stage}\nProdutos disponíveis: ${catalogNames || "Nenhum cadastrado"}\nHistórico:\n${transcript}`,
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "meell_conversation_analysis",
            strict: true,
            schema: {
              type: "object",
              properties: {
                summary: { type: "string" },
                suggestions: { type: "array", items: { type: "string" } },
              },
              required: ["summary", "suggestions"],
              additionalProperties: false,
            },
          },
        },
      });

      const raw = extractResponseText(res.output);
      const parsed = JSON.parse(raw) as { summary: string; suggestions: string[] };
      return {
        summary: parsed.summary,
        suggestions: parsed.suggestions.slice(0, 3),
      };
    } catch (err) {
      if (err instanceof GatewayError) {
        throw new Error(`Não foi possível analisar agora (${err.code}).`);
      }
      throw err;
    }
  });
