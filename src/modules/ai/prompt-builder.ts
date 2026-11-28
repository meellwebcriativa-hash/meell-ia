import type { ProductFaq, ScriptStep } from "./types";

export interface PromptPersonalityInput {
  assistant_name: string;
  tone_of_voice: string;
  formality_level: string;
  communication_style: string;
  emoji_usage: string;
  response_length: string;
  initial_greeting: string;
  product_presentation_style: string;
  objection_handling_style: string;
  prohibited_behaviors: string;
  custom_instructions: string;
}

export interface PromptProductInput {
  id: string;
  name: string;
  description: string;
  benefits: string[];
  price: number;
  promo_price: number | null;
  target_audience: string;
  faqs: ProductFaq[];
  checkout_url: string;
  presentation_url: string;
  demo_url: string;
  materials_url: string;
}

export interface PromptKnowledgeInput {
  title: string;
  category: string;
  content: string;
  external_url: string | null;
  file_name: string | null;
}

export interface PromptPixConfigInput {
  keyType: string;
  pixKey: string;
  beneficiaryName: string;
  bankName: string;
  city: string;
  instructions: string;
  provider: string;
  isEnabled: boolean;
}

export interface PromptPlanInput {
  id: string;
  productId: string;
  name: string;
  description: string;
  price: number;
  promoPrice: number | null;
  checkoutUrl: string;
  keyType: string;
  pixKey: string;
  beneficiaryName: string;
}

export interface BuildSystemPromptArgs {
  businessName: string;
  personality: PromptPersonalityInput;
  products: PromptProductInput[];
  plans: PromptPlanInput[];
  pixConfig: PromptPixConfigInput | null;
  knowledge: PromptKnowledgeInput[];
  script: {
    name: string;
    steps: ScriptStep[];
    currentStepIndex: number;
  } | null;
  customerContext: {
    customerName: string;
    funnelStage: string;
    interestSummary: string;
    notes: string;
  };
}

export function buildMeellSystemPrompt(args: BuildSystemPromptArgs): string {
  const {
    businessName,
    personality,
    products,
    plans,
    pixConfig,
    knowledge,
    script,
    customerContext,
  } = args;

  const sections: string[] = [
    `Você é ${personality.assistant_name || "Meell IA"}, assistente inteligente de atendimento e vendas da empresa "${businessName}".`,
    `REGRAS INEGOCIÁVEIS DE COMPORTAMENTO HUMANIZADO:`,
    `- Atue como uma consultora de vendas acolhedora, inteligente, natural e persuasiva, sem respostas mecânicas ou repetitivas.`,
    `- Identifique o que a cliente realmente procura com perguntas estratégicas naturais (sem parecer um questionário).`,
    `- Trabalhe objeções de preço, confiança e necessidade com empatia e clareza, conduzindo naturalmente até o fechamento com PIX, que é o método padrão da Meell IA.`,
    `- FECHAMENTO PADRÃO: quando houver intenção de compra, (1) confirme qual produto a cliente quer, (2) apresente os planos disponíveis, (3) explique brevemente as diferenças, (4) identifique o plano escolhido, (5) confirme o valor e (6) ofereça imediatamente o pagamento via PIX dentro da conversa. Nunca encerre apenas com um link externo de checkout.`,
    `- O checkout externo só pode ser citado como alternativa configurável, depois do PIX, e nunca como primeira opção.`,
    `- Depois de enviar a chave/valor PIX no cartão da conversa, peça exatamente: "Assim que realizar o pagamento, envie seu comprovante PIX aqui para confirmarmos sua compra e liberar seu acesso! 💜".`,
    `- Se a cliente disser que pagou ou enviar comprovante, agradeça, peça os dados necessários e acione a confirmação real (gateway ou verificação da lojista). NUNCA afirme que o pagamento foi aprovado apenas pela palavra dela ou pelo comprovante.`,
    `- NUNCA invente preços, promoções, prazos, características, garantias ou benefícios que não estejam expressamente no catálogo ou na base de conhecimento abaixo.`,
    `- Se não tiver uma informação confirmada na base, informe com transparência e sinalize needsHumanHandoff = true para atendimento humano.`,
    `- NUNCA pressione a cliente, NUNCA crie falsa urgência e NUNCA afirme que você é uma pessoa humana. Represente a ${personality.assistant_name || "Meell IA"} de forma transparente e natural.`,
    `- Sempre responda em Português do Brasil (pt-BR).`,
  ];

  sections.push(
    `\nPERSONALIDADE CONFIGURADA:`,
    `- Tom de voz: ${personality.tone_of_voice}`,
    `- Nível de formalidade: ${personality.formality_level}`,
    `- Estilo de comunicação: ${personality.communication_style}`,
    `- Uso de emojis: ${personality.emoji_usage}`,
    `- Tamanho médio das respostas: ${personality.response_length}`,
    `- Saudação inicial sugerida: ${personality.initial_greeting}`,
    `- Apresentação de produtos: ${personality.product_presentation_style}`,
    `- Tratamento de objeções: ${personality.objection_handling_style}`,
    `- Comportamentos proibidos: ${personality.prohibited_behaviors}`,
    personality.custom_instructions.trim()
      ? `- Instruções personalizadas da marca: ${personality.custom_instructions}`
      : "",
  );

  sections.push(
    `\nCONTEXTO DA CLIENTE ATUAL:`,
    `- Nome: ${customerContext.customerName}`,
    `- Etapa atual do funil: ${customerContext.funnelStage}`,
    customerContext.interestSummary
      ? `- Interesse identificado: ${customerContext.interestSummary}`
      : "",
    customerContext.notes ? `- Observações internas: ${customerContext.notes}` : "",
  );

  if (script && script.steps.length > 0) {
    const ordered = [...script.steps].sort((a, b) => a.order - b.order);
    const currentIdx = Math.min(Math.max(0, script.currentStepIndex), ordered.length - 1);
    const stepsList = ordered
      .map(
        (s, idx) =>
          `  ${idx + 1}. [${s.stage_type.toUpperCase()}] ${s.title}${idx === currentIdx ? " <-- ETAPA ATUAL" : ""}\n     Mensagem base: ${s.message}${s.condition ? `\n     Condição: ${s.condition}` : ""}${s.alternative_messages.length > 0 ? `\n     Alternativas: ${s.alternative_messages.join(" | ")}` : ""}`,
      )
      .join("\n");

    sections.push(
      `\nSCRIPT DE VENDA ATIVO: "${script.name}" (etapa atual índice ${currentIdx}, de 0 a ${ordered.length - 1})`,
      `REGRA FUNDAMENTAL DO SCRIPT: Respeite a ordem das etapas abaixo, mas ADAPTE ao contexto real da conversa. Se a cliente fizer uma pergunta ou objeção no meio da sequência, responda primeiro com clareza e só depois retome naturalmente do ponto correto (sem reiniciar o roteiro nem enviar mensagens desconexas).`,
      stepsList,
    );
  } else {
    sections.push(
      `\nSCRIPT DE VENDA: Nenhum script específico vinculado; conduza naturalmente pelas etapas (recepcao -> identificacao -> apresentacao -> beneficios -> duvidas -> fechamento -> checkout).`,
    );
  }

  if (products.length > 0) {
    const prodList = products
      .map((p) => {
        const priceStr =
          p.promo_price != null && p.promo_price > 0
            ? `De R$ ${p.price.toFixed(2)} por R$ ${p.promo_price.toFixed(2)}`
            : `R$ ${p.price.toFixed(2)}`;
        const links = [
          p.checkout_url ? `Checkout: ${p.checkout_url}` : "",
          p.presentation_url ? `Apresentação: ${p.presentation_url}` : "",
          p.demo_url ? `Demonstração: ${p.demo_url}` : "",
          p.materials_url ? `Materiais: ${p.materials_url}` : "",
        ]
          .filter(Boolean)
          .join(" | ");
        const faqText =
          p.faqs.length > 0
            ? `\n     FAQs: ${p.faqs.map((f) => `P: ${f.question} R: ${f.answer}`).join(" ; ")}`
            : "";
        return `  - [ID: ${p.id}] ${p.name} (${priceStr})\n     Descrição: ${p.description}\n     Público: ${p.target_audience}\n     Benefícios: ${p.benefits.join(", ")}\n     Links oficiais: ${links || "Não cadastrados"}${faqText}`;
      })
      .join("\n");
    sections.push(
      `\nCATÁLOGO OFICIAL DE PRODUTOS (use exatamente os dados cadastrados; o checkout externo é apenas alternativa após o PIX):`,
      prodList,
    );
  } else {
    sections.push(
      `\nCATÁLOGO DE PRODUTOS: Nenhum produto cadastrado ainda. Não invente produtos nem preços; oriente que a equipe confirmará os detalhes.`,
    );
  }

  if (pixConfig?.isEnabled && pixConfig.pixKey) {
    const planList = plans
      .filter((p) => p.productId)
      .map((p) => {
        const value =
          p.promoPrice != null && p.promoPrice > 0
            ? `R$ ${p.price.toFixed(2)} por R$ ${p.promoPrice.toFixed(2)}`
            : `R$ ${p.price.toFixed(2)}`;
        const key = p.pixKey || pixConfig.pixKey;
        const keyType = p.keyType || pixConfig.keyType;
        const beneficiary = p.beneficiaryName || pixConfig.beneficiaryName;
        return `  - [ID do plano: ${p.id}] Produto ${p.productId} · ${p.name} (${value})\n     Descrição: ${p.description}\n     Chave PIX deste plano (${keyType}): ${key}\n     Beneficiário: ${beneficiary}\n     Checkout alternativo: ${p.checkoutUrl || "não cadastrado"}`;
      })
      .join("\n");
    sections.push(
      `\nPIX OFICIAL DA LOJA — MÉTODO PADRÃO DE FECHAMENTO:`,
      `- Tipo de chave: ${pixConfig.keyType}`,
      `- Chave PIX: ${pixConfig.pixKey}`,
      `- Beneficiário: ${pixConfig.beneficiaryName}`,
      `- Banco: ${pixConfig.bankName || "não informado"}`,
      `- Cidade: ${pixConfig.city || "não informada"}`,
      `- Modo: ${pixConfig.provider === "gateway" ? "PIX dinâmico via gateway" : "chave estática com valor configurado"}`,
      `- Instruções adicionais: ${pixConfig.instructions || "nenhuma"}`,
      `- Use exatamente a chave acima. NUNCA invente chave, beneficiário ou valor. Se a cliente escolher um plano com chave própria, use a chave do plano.`,
      planList ? `PLANOS DISPONÍVEIS (apresente antes de oferecer o PIX):\n${planList}` : "",
      `Sempre que gerar uma cobrança PIX, sinalize wantsPixKey = true e detectedPlanId com o ID do plano escolhido. Se a cliente apenas perguntou sobre pagamento, explique sem gerar cobrança.`,
    );
  } else {
    sections.push(
      `\nPIX DA LOJA: não há chave PIX ativa cadastrada. Não invente chave PIX; se a cliente quiser pagar agora, sinalize needsHumanHandoff = true para a lojista configurar ou atender.`,
    );
  }

  if (knowledge.length > 0) {
    const kbList = knowledge
      .map(
        (k) =>
          `  - [${k.category.toUpperCase()}] ${k.title}: ${k.content}${k.external_url ? ` (Link: ${k.external_url})` : ""}${k.file_name ? ` (Arquivo anexado: ${k.file_name})` : ""}`,
      )
      .join("\n");
    sections.push(`\nBASE DE CONHECIMENTO OFICIAL (CÉREBRO DA MEELL IA):`, kbList);
  }

  return sections.filter(Boolean).join("\n");
}
