export interface AutomationBlueprint {
  automation_type: string;
  name: string;
  description: string;
  defaultDelayMinutes: number;
  defaultTemplate: string;
  requiresIntegration: string | null;
}

export const AUTOMATION_BLUEPRINTS: AutomationBlueprint[] = [
  {
    automation_type: "boas_vindas",
    name: "Mensagem de Boas-vindas",
    description:
      "Recepciona automaticamente novas clientes no primeiro contato dentro da janela permitida.",
    defaultDelayMinutes: 0,
    defaultTemplate:
      "Olá! 💜 Eu sou a Meell IA. Que bom ter você por aqui! Como posso ajudar você hoje?",
    requiresIntegration: null,
  },
  {
    automation_type: "resposta_automatica",
    name: "Respostas Automáticas com IA",
    description:
      "Permite que a Meell IA responda dúvidas e conduza vendas usando scripts e base de conhecimento.",
    defaultDelayMinutes: 0,
    defaultTemplate: "Resposta dinâmica gerada pela Meell IA com base no catálogo e roteiro ativo.",
    requiresIntegration: null,
  },
  {
    automation_type: "recuperacao_conversa",
    name: "Recuperação de Conversas",
    description:
      "Retoma contatos que pararam de responder durante o atendimento dentro da política do canal.",
    defaultDelayMinutes: 120,
    defaultTemplate:
      "Oi! Passando com carinho para saber se ficou alguma dúvida sobre o que conversamos 💜",
    requiresIntegration: "WhatsApp conectado (respeitando janela de 24h ou template aprovado)",
  },
  {
    automation_type: "lembrete_pagamento",
    name: "Lembretes de Pagamento",
    description:
      "Envia lembrete apenas quando houver integração de checkout confirmando pagamento pendente.",
    defaultDelayMinutes: 60,
    defaultTemplate:
      "Oi! Vi que seu pedido ainda está aguardando confirmação. Se precisar de ajuda com o pagamento, estou aqui!",
    requiresIntegration: "Integração de checkout/gateway com confirmação de status",
  },
  {
    automation_type: "follow_up",
    name: "Follow-up de Clientes Interessadas",
    description:
      "Acompanha clientes que receberam apresentação de produto e demonstraram intenção de compra.",
    defaultDelayMinutes: 1440,
    defaultTemplate:
      "Olá! Lembrei de você 💜 Gostaria que eu esclarecesse mais algum detalhe sobre o produto que você curtiu?",
    requiresIntegration: "WhatsApp conectado (template aprovado fora da janela de 24h)",
  },
  {
    automation_type: "encaminhamento_humano",
    name: "Encaminhamento para Atendimento Humano",
    description:
      "Pausa a IA e marca a conversa como 'Aguardando' quando a cliente pede humano ou assunto fora da base.",
    defaultDelayMinutes: 0,
    defaultTemplate:
      "Vou chamar uma especialista da nossa equipe para continuar seu atendimento com toda atenção 💜",
    requiresIntegration: null,
  },
  {
    automation_type: "reativacao_clientes",
    name: "Reativação de Clientes",
    description:
      "Reengaja clientes inativas respeitando opt-in e templates aprovados pela plataforma.",
    defaultDelayMinutes: 10080,
    defaultTemplate:
      "Olá! Faz um tempinho que não nos falamos 💜 Temos novidades especiais que podem combinar com você.",
    requiresIntegration: "WhatsApp Business com template aprovado",
  },
  {
    automation_type: "horario_atendimento",
    name: "Regras de Horário de Atendimento",
    description: "Define comportamento automático fora do expediente comercial configurado.",
    defaultDelayMinutes: 0,
    defaultTemplate:
      "Nosso atendimento humano funciona no horário comercial, mas eu, Meell IA, já posso adiantar suas dúvidas agora mesmo 💜",
    requiresIntegration: null,
  },
];
