/**
 * Núcleo do motor Meell IA — somente servidor.
 * Usado pela server function autenticada e pelo chat público dos anúncios.
 * Nunca importar este arquivo em componentes de interface.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateResponse, GatewayError, type ResponsesModels } from "@lovable.dev/ai-gateway";
import type { Database } from "@/integrations/supabase/types";
import { createPixCharge } from "@/modules/pix/server";
import { parsePixCardPayload, type PixCardPayload } from "@/modules/pix/pix";
import { buildMeellSystemPrompt } from "./prompt-builder";
import type { ProductFaq, ScriptStep } from "./types";

type AiClient = SupabaseClient<Database>;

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

export interface MeellReplyStructured {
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
  detectedPlanId: string;
  wantsPixKey: boolean;
  paymentClaim: boolean;
  needsHumanHandoff: boolean;
  handoffReason: string;
}

export interface GeneratedMeellReply {
  message: Record<string, unknown>;
  pixCard?: PixCardPayload;
  needsHumanHandoff: boolean;
  handoffReason: string;
  detectedFunnelStage: string;
}

/** Gera, persiste e atualiza o contexto de uma resposta real da Meell IA. */
export async function generateAndStoreMeellReply(
  supabase: AiClient,
  conversationId: string,
  userId: string,
  model?: string,
): Promise<GeneratedMeellReply> {
  const [convRes, msgsRes, profileRes, persRes, productsRes, kbRes, pixConfigRes, plansRes] =
    await Promise.all([
      supabase
        .from("conversations")
        .select("*")
        .eq("id", conversationId)
        .eq("user_id", userId)
        .single(),
      supabase
        .from("messages")
        .select("sender_type, content, media_type, media_name, created_at")
        .eq("conversation_id", conversationId)
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(80),
      supabase
        .from("profiles")
        .select("business_name, ai_enabled, ai_model")
        .eq("id", userId)
        .maybeSingle(),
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
      supabase.from("pix_configs").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("product_plans").select("*").eq("user_id", userId).eq("is_active", true),
    ]);

  if (convRes.error || !convRes.data) throw new Error("Conversa não encontrada.");
  const conversation = convRes.data;
  if (profileRes.data && !profileRes.data.ai_enabled) {
    throw new Error("A Meell IA está pausada nas configurações globais.");
  }
  if (!conversation.ai_auto_enabled) {
    throw new Error("O atendimento automático está pausado nesta conversa.");
  }

  let scriptData: { name: string; steps: ScriptStep[]; currentStepIndex: number } | null = null;
  const scriptQuery = supabase.from("sales_scripts").select("name, steps").eq("user_id", userId);
  const { data: scriptRow } = conversation.active_script_id
    ? await scriptQuery.eq("id", conversation.active_script_id).maybeSingle()
    : await scriptQuery
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
  if (scriptRow && Array.isArray(scriptRow.steps)) {
    scriptData = {
      name: scriptRow.name,
      steps: scriptRow.steps as unknown as ScriptStep[],
      currentStepIndex: conversation.current_script_step,
    };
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

  const plans = (plansRes.data ?? []).map((plan) => ({
    id: plan.id,
    productId: plan.product_id,
    name: plan.name,
    description: plan.description,
    price: Number(plan.price ?? 0),
    promoPrice: plan.promo_price != null ? Number(plan.promo_price) : null,
    checkoutUrl: plan.checkout_url,
    keyType: plan.key_type || pixConfigRes.data?.key_type || "",
    pixKey: plan.pix_key || pixConfigRes.data?.pix_key || "",
    beneficiaryName: plan.beneficiary_name || pixConfigRes.data?.beneficiary_name || "",
  }));

  const pixConfig = pixConfigRes.data
    ? {
        keyType: pixConfigRes.data.key_type,
        pixKey: pixConfigRes.data.pix_key,
        beneficiaryName: pixConfigRes.data.beneficiary_name,
        bankName: pixConfigRes.data.bank_name,
        city: pixConfigRes.data.city,
        instructions: pixConfigRes.data.additional_instructions,
        provider: pixConfigRes.data.provider,
        isEnabled: pixConfigRes.data.is_enabled,
      }
    : null;

  const systemPrompt = buildMeellSystemPrompt({
    businessName: profileRes.data?.business_name || "Minha Loja",
    personality,
    products,
    plans,
    pixConfig,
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
    return { role, content: `${m.content}${mediaHint}`.trim() || "[Mensagem de mídia]" };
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
    const selectedModel = (model ||
      profileRes.data?.ai_model ||
      "openai/gpt-6-astra") as ResponsesModels;
    const aiRes = await generateResponse({
      model: selectedModel,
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
              detectedPlanId: { type: "string" },
              wantsPixKey: { type: "boolean" },
              paymentClaim: { type: "boolean" },
              needsHumanHandoff: { type: "boolean" },
              handoffReason: { type: "string" },
            },
            required: [
              "reply",
              "nextScriptStep",
              "detectedFunnelStage",
              "detectedInterest",
              "detectedProductId",
              "detectedPlanId",
              "wantsPixKey",
              "paymentClaim",
              "needsHumanHandoff",
              "handoffReason",
            ],
            additionalProperties: false,
          },
        },
      },
    } as Parameters<typeof generateResponse>[0]);

    const rawText = extractResponseText(aiRes.output);
    if (!rawText) throw new Error("A IA não retornou texto na resposta.");
    const parsed = JSON.parse(rawText) as MeellReplyStructured;
    const selectedPlan = plans.find((plan) => plan.id === parsed.detectedPlanId);
    const validProduct =
      products.find((p) => p.id === parsed.detectedProductId) ??
      (selectedPlan ? products.find((p) => p.id === selectedPlan.productId) : undefined);
    const maxStep = scriptData ? Math.max(0, scriptData.steps.length - 1) : 0;
    const boundedStep = Math.min(Math.max(0, Number(parsed.nextScriptStep) || 0), maxStep);

    let needsHandoff = parsed.needsHumanHandoff === true || parsed.paymentClaim === true;
    let handoffReason =
      parsed.handoffReason ||
      (parsed.paymentClaim
        ? "Cliente informou pagamento; confirmar no gateway ou no painel da lojista."
        : "");

    const { data: savedMsg, error: msgErr } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversation.id,
        user_id: userId,
        sender_type: "ai",
        content: parsed.reply || "",
        media_type: "text",
        delivery_status: "delivered",
        script_step_index: boundedStep,
      })
      .select("*")
      .single();
    if (msgErr || !savedMsg) {
      throw new Error(`Erro ao salvar resposta da IA: ${msgErr?.message ?? "desconhecido"}`);
    }

    let pixCard: PixCardPayload | undefined;
    let pixMessageCreatedAt = "";
    const closingStage = ["fechamento", "checkout", "venda_concluida"].includes(
      parsed.detectedFunnelStage,
    );
    const shouldOfferPix = Boolean(
      validProduct && !needsHandoff && (parsed.wantsPixKey === true || closingStage),
    );
    const alreadyOfferedPix = (msgsRes.data ?? []).some((m) => {
      if (m.media_type !== "pix") return false;
      const previous = parsePixCardPayload(m.content);
      if (!previous) return false;
      const recent = Date.now() - new Date(m.created_at).getTime() < 30 * 60 * 1000;
      return (
        recent &&
        previous.productId ===
          (selectedPlan?.productId ?? validProduct?.id ?? previous.productId) &&
        previous.planId === (selectedPlan?.id ?? previous.planId)
      );
    });

    if (validProduct && shouldOfferPix && !alreadyOfferedPix) {
      try {
        const created = await createPixCharge(supabase, {
          conversationId: conversation.id,
          userId,
          productId: validProduct.id,
          planId: selectedPlan?.id ?? null,
          source: "ai",
        });
        pixCard = created.card;
        pixMessageCreatedAt = created.message.created_at;
      } catch (pixError) {
        needsHandoff = true;
        handoffReason = `Não foi possível gerar o PIX automaticamente: ${
          pixError instanceof Error ? pixError.message : "erro desconhecido"
        }`;
      }
    }

    const nextPotential = pixCard
      ? pixCard.amount
      : validProduct != null
        ? (validProduct.promo_price ?? validProduct.price)
        : Number(conversation.potential_value ?? 0);
    const updatePayload: Database["public"]["Tables"]["conversations"]["Update"] = {
      funnel_stage: parsed.detectedFunnelStage,
      current_script_step: boundedStep,
      last_message_preview: pixCard
        ? `PIX enviado: ${pixCard.productName}${pixCard.planName ? ` — ${pixCard.planName}` : ""}`
        : (parsed.reply || "").slice(0, 140),
      last_message_at: pixMessageCreatedAt || savedMsg.created_at,
      potential_value: nextPotential,
    };
    if (parsed.detectedInterest?.trim()) {
      updatePayload["interest_summary"] = parsed.detectedInterest.trim().slice(0, 220);
    }
    if (validProduct) updatePayload["interested_product_id"] = validProduct.id;
    if (needsHandoff) {
      updatePayload["status"] = "aguardando";
      updatePayload["ai_auto_enabled"] = false;
    }
    await supabase
      .from("conversations")
      .update(updatePayload)
      .eq("id", conversation.id)
      .eq("user_id", userId);

    return {
      message: savedMsg as unknown as Record<string, unknown>,
      ...(pixCard ? { pixCard } : {}),
      needsHumanHandoff: needsHandoff,
      handoffReason,
      detectedFunnelStage: parsed.detectedFunnelStage,
    };
  } catch (err) {
    if (err instanceof GatewayError) {
      throw new Error(`Motor de IA indisponível no momento (${err.code}): ${err.message}`);
    }
    throw err;
  }
}
