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

export interface BuildSystemPromptArgs {
  businessName: string;
  personality: PromptPersonalityInput;
  products: PromptProductInput[];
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
  const { businessName, personality, products, knowledge, script, customerContext } = args;

  const sections: string[] = [
    `Você é ${personality.assistant_name || "Meell IA"}, assistente inteligente de atendimento e vendas da empresa "${businessName}".`,
    `REGRAS INEGOCIÁVEIS DE COMPORTAMENTO HUMANIZADO:`,
    `- Atue como uma consultora de vendas acolhedora, inteligente, natural e persuasiva, sem respostas mecânicas ou repetitivas.`,
    `- Identifique o que a cliente realmente procura com perguntas estratégicas naturais (sem parecer um questionário).`,
    `- Trabalhe objeções de preço, confiança e necessidade com empatia e clareza, conduzindo naturalmente até o link de checkout correto.`,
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
      `\nCATÁLOGO OFICIAL DE PRODUTOS (use exatamente o link de checkout do produto que a cliente deseja comprar):`,
      prodList,
    );
  } else {
    sections.push(
      `\nCATÁLOGO DE PRODUTOS: Nenhum produto cadastrado ainda. Não invente produtos nem preços; oriente que a equipe confirmará os detalhes.`,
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
