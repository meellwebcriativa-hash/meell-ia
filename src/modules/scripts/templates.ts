import type { ScriptStep } from "@/modules/ai/types";

export function createSevenStageSalesSteps(): ScriptStep[] {
  return [
    {
      id: crypto.randomUUID(),
      order: 0,
      stage_type: "recepcao",
      title: "Etapa 1 — Recepção",
      message:
        "Olá! 💜 Seja muito bem-vinda! Eu sou a Meell IA, assistente inteligente de atendimento. Como posso ajudar você hoje?",
      condition: "Primeiro contato da cliente",
      delay_seconds: 2,
      media_type: "none",
      media_url: "",
      media_name: "",
      alternative_messages: [
        "Oi! Que alegria falar com você 💜 Sou a Meell IA. Me conta o que você está buscando hoje?",
      ],
    },
    {
      id: crypto.randomUUID(),
      order: 1,
      stage_type: "identificacao",
      title: "Etapa 2 — Identificação",
      message:
        "Para eu te indicar exatamente a melhor opção, me conta rapidinho: qual resultado ou necessidade você quer resolver agora?",
      condition: "Após a cliente responder à saudação",
      delay_seconds: 3,
      media_type: "none",
      media_url: "",
      media_name: "",
      alternative_messages: [],
    },
    {
      id: crypto.randomUUID(),
      order: 2,
      stage_type: "apresentacao",
      title: "Etapa 3 — Apresentação",
      message:
        "Perfeito, entendi exatamente o que você procura! Pelo que você me contou, a opção que mais combina com o seu momento é o produto cadastrado para essa necessidade.",
      condition: "Necessidade identificada",
      delay_seconds: 4,
      media_type: "none",
      media_url: "",
      media_name: "",
      alternative_messages: [],
    },
    {
      id: crypto.randomUUID(),
      order: 3,
      stage_type: "beneficios",
      title: "Etapa 4 — Benefícios",
      message:
        "Olha o que está incluso e como funciona na prática: apresente apenas os benefícios e condições reais do catálogo cadastrado.",
      condition: "Cliente demonstrou interesse no produto apresentado",
      delay_seconds: 4,
      media_type: "none",
      media_url: "",
      media_name: "",
      alternative_messages: [],
    },
    {
      id: crypto.randomUUID(),
      order: 4,
      stage_type: "duvidas",
      title: "Etapa 5 — Dúvidas e Objeções",
      message:
        "Ficou alguma dúvida sobre como funciona, acesso ou investimento? Pode perguntar à vontade, estou aqui para te ajudar com total transparência.",
      condition: "Cliente com perguntas ou objeções",
      delay_seconds: 3,
      media_type: "none",
      media_url: "",
      media_name: "",
      alternative_messages: [],
    },
    {
      id: crypto.randomUUID(),
      order: 5,
      stage_type: "fechamento",
      title: "Etapa 6 — Fechamento",
      message:
        "Faz sentido para você garantir essa opção agora? Posso te enviar o link oficial para finalizar com segurança.",
      condition: "Dúvidas esclarecidas e sinal positivo de compra",
      delay_seconds: 3,
      media_type: "none",
      media_url: "",
      media_name: "",
      alternative_messages: [],
    },
    {
      id: crypto.randomUUID(),
      order: 6,
      stage_type: "checkout",
      title: "Etapa 7 — Checkout",
      message:
        "Aqui está o link oficial do checkout do produto escolhido! Assim que finalizar, me avise aqui se precisar de qualquer suporte 💜",
      condition: "Cliente confirmou interesse em finalizar a compra",
      delay_seconds: 2,
      media_type: "link",
      media_url: "",
      media_name: "Link de Checkout do Produto",
      alternative_messages: [],
    },
  ];
}
