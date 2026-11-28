import { createServerFn } from "@tanstack/react-start";
import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildMeellSystemPrompt } from "./prompt-builder";
import type { ProductFaq, ScriptStep } from "./types";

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

interface MeellReplyStructured {
  reply: string;
  nextScriptStep: number;
  detectedFunnelStage:
    | "recepcao"
    | "identificacao"
    | "apresentacao"
    | "beneficios"
    | "duvidas"
    | "fechamento"
    | "checkout"
    | "venda_concluida";
  detectedInterest: string;
  detectedProductId: string;
  needsHumanHandoff: boolean;
  handoffReason: string;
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
    const { supabase, userId } = context;

    const [convRes, msgsRes, profileRes, persRes, productsRes, kbRes] = await Promise.all([
      supabase
        .from("conversations")
        .select("*")
        .eq("id", data.conversationId)
        .eq("user_id", userId)
        .single(),
      supabase
        .from("messages")
        .select("sender_type, content, media_type, media_name, created_at")
        .eq("conversation_id", data.conversationId)
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(80),
      supabase.from("profiles").select("business_name, ai_enabled").eq("id", userId).maybeSingle(),
      supabase.from("ai_personalities").select("*").eq("user_id", userId).maybeSingle(),
      supabase
        .from("products")
        .select("*")
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("knowledge_items")
        .select("title, category, content, external_url, file_name")
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    if (convRes.error || !convRes.data) {
      throw new Error("Conversa não encontrada.");
    }

    const conversation = convRes.data;
    if (profileRes.data && !profileRes.data.ai_enabled) {
      throw new Error("A Meell IA está pausada nas configurações globais.");
    }

    // Load active script (linked to conversation or first active user script)
    let scriptData: { name: string; steps: ScriptStep[]; currentStepIndex: number } | null = null;
    if (conversation.active_script_id) {
      const { data: s } = await supabase
        .from("sales_scripts")
        .select("name, steps")
        .eq("id", conversation.active_script_id)
        .eq("user_id", userId)
        .maybeSingle();
      if (s && Array.isArray(s.steps)) {
        scriptData = {
          name: s.name,
          steps: s.steps as unknown as ScriptStep[],
          currentStepIndex: conversation.current_script_step,
        };
      }
    } else {
      const { data: s } = await supabase
        .from("sales_scripts")
        .select("name, steps")
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (s && Array.isArray(s.steps)) {
        scriptData = {
          name: s.name,
          steps: s.steps as unknown as ScriptStep[],
          currentStepIndex: conversation.current_script_step,
        };
      }
    }

    const personality = persRes.data ?? {
      assistant_name: "Meell IA",
      tone_of_voice: "acolhedor_consultivo",
      formality_level: "equilibrado",
      communication_style: "humanizado_persuasivo",
      emoji_usage: "moderado",
      response_length: "medio",
      initial_greeting:
        "Olá! 💜 Eu sou a Meell IA, assistente inteligente de vendas. Como posso ajudar você hoje?",
      product_presentation_style: "Focar nos benefícios práticos e conduzir até o checkout.",
      objection_handling_style: "Acolher com empatia e responder com base em dados reais.",
      prohibited_behaviors:
        "Nunca inventar preços ou garantias. Nunca pressionar. Nunca afirmar que é humana.",
      custom_instructions: "",
    };

    const products = (productsRes.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      benefits: p.benefits ?? [],
      price: Number(p.price ?? 0),
      promo_price: p.promo_price != null ? Number(p.promo_price) : null,
      target_audience: p.target_audience,
      faqs: Array.isArray(p.faqs) ? (p.faqs as unknown as ProductFaq[]) : [],
      checkout_url: p.checkout_url,
      presentation_url: p.presentation_url,
      demo_url: p.demo_url,
      materials_url: p.materials_url,
    }));

    const systemPrompt = buildMeellSystemPrompt({
      businessName: profileRes.data?.business_name || "Minha Loja",
      personality,
      products,
      knowledge: kbRes.data ?? [],
      script: scriptData,
      customerContext: {
        customerName: conversation.customer_name,
        funnelStage: conversation.funnel_stage,
        interestSummary: conversation.interest_summary,
        notes: conversation.notes,
      },
    });

    const history = (msgsRes.data ?? []).map((m) => {
      const mediaHint =
        m.media_type !== "text" ? ` [Anexo ${m.media_type}: ${m.media_name || "arquivo"}]` : "";
      const role: "user" | "assistant" = m.sender_type === "customer" ? "user" : "assistant";
      return {
        role,
        content: `${m.content}${mediaHint}`.trim() || "[Mensagem de mídia]",
      };
    });

    const inputMessages: Array<{ role: "user" | "assistant"; content: string }> =
      history.length > 0
        ? history
        : [
            {
              role: "user",
              content: `A cliente ${conversation.customer_name} acabou de iniciar o atendimento. Envie a recepção inicial.`,
            },
          ];

    try {
      const aiRes = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions: systemPrompt,
        input: inputMessages,
        text: {
          format: {
            type: "json_schema",
            name: "meell_sales_reply",
            strict: true,
            schema: {
              type: "object",
              properties: {
                reply: { type: "string" },
                nextScriptStep: { type: "integer" },
                detectedFunnelStage: {
                  type: "string",
                  enum: [
                    "recepcao",
                    "identificacao",
                    "apresentacao",
                    "beneficios",
                    "duvidas",
                    "fechamento",
                    "checkout",
                    "venda_concluida",
                  ],
                },
                detectedInterest: { type: "string" },
                detectedProductId: { type: "string" },
                needsHumanHandoff: { type: "boolean" },
                handoffReason: { type: "string" },
              },
              required: [
                "reply",
                "nextScriptStep",
                "detectedFunnelStage",
                "detectedInterest",
                "detectedProductId",
                "needsHumanHandoff",
                "handoffReason",
              ],
              additionalProperties: false,
            },
          },
        },
      });

      const rawText = extractResponseText(aiRes.output);
      if (!rawText) {
        throw new Error("A IA não retornou texto na resposta.");
      }

      const parsed = JSON.parse(rawText) as MeellReplyStructured;
      const validProduct = products.find((p) => p.id === parsed.detectedProductId);
      const maxStep = scriptData ? Math.max(0, scriptData.steps.length - 1) : 0;
      const boundedStep = Math.min(Math.max(0, parsed.nextScriptStep), maxStep);

      const { data: savedMsg, error: msgErr } = await supabase
        .from("messages")
        .insert({
          conversation_id: conversation.id,
          user_id: userId,
          sender_type: "ai",
          content: parsed.reply,
          media_type: "text",
          delivery_status: "delivered",
          script_step_index: boundedStep,
        })
        .select("*")
        .single();

      if (msgErr || !savedMsg) {
        throw new Error(`Erro ao salvar resposta da IA: ${msgErr?.message ?? "desconhecido"}`);
      }

      const nextPotential =
        validProduct != null
          ? validProduct.promo_price ?? validProduct.price
          : Number(conversation.potential_value ?? 0);

      const updatePayload: Record<string, unknown> = {
        funnel_stage: parsed.detectedFunnelStage,
        current_script_step: boundedStep,
        last_message_preview: parsed.reply.slice(0, 140),
        last_message_at: savedMsg.created_at,
        potential_value: nextPotential,
      };
      if (parsed.detectedInterest.trim()) {
        updatePayload["interest_summary"] = parsed.detectedInterest.trim().slice(0, 220);
      }
      if (validProduct) {
        updatePayload["interested_product_id"] = validProduct.id;
      }
      if (parsed.needsHumanHandoff) {
        updatePayload["status"] = "aguardando";
        updatePayload["ai_auto_enabled"] = false;
      }

      await supabase
        .from("conversations")
        .update(updatePayload)
        .eq("id", conversation.id)
        .eq("user_id", userId);

      return {
        message: savedMsg,
        needsHumanHandoff: parsed.needsHumanHandoff,
        handoffReason: parsed.handoffReason,
        detectedFunnelStage: parsed.detectedFunnelStage,
      };
    } catch (err) {
      if (err instanceof GatewayError) {
        throw new Error(`Motor de IA indisponível no momento (${err.code}): ${err.message}`);
      }
      throw err;
    }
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
      .map((m) => `${m.sender_type === "customer" ? "Cliente" : "Atendimento"}: ${m.content}`)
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

    const catalogNames = (productsRes.data ?? []).map((p) => p.name).join(", ");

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