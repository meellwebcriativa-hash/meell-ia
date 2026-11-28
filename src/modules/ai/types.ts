export interface ScriptStep {
  id: string;
  order: number;
  stage_type:
    | "recepcao"
    | "identificacao"
    | "apresentacao"
    | "beneficios"
    | "duvidas"
    | "fechamento"
    | "checkout";
  title: string;
  message: string;
  condition: string;
  delay_seconds: number;
  media_type: "none" | "image" | "video" | "audio" | "document" | "link";
  media_url: string;
  media_name: string;
  alternative_messages: string[];
}

export interface ProductFaq {
  question: string;
  answer: string;
}

export interface AIProviderOption {
  key: "lovable_ai" | "openai" | "anthropic" | "google_gemini" | "custom";
  name: string;
  defaultModel: string;
  status: "active" | "ready_for_backend";
  description: string;
  secretEnvHint: string;
}

export const AI_PROVIDER_CATALOG: AIProviderOption[] = [
  {
    key: "lovable_ai",
    name: "Motor Integrado Meell IA (GPT-6 Astra)",
    defaultModel: "openai/gpt-6-astra",
    status: "active",
    description:
      "Ativo imediatamente no servidor seguro sem necessidade de gerenciar chaves externas.",
    secretEnvHint: "Gerenciado automaticamente",
  },
  {
    key: "openai",
    name: "OpenAI (Chave Própria)",
    defaultModel: "gpt-4.1",
    status: "ready_for_backend",
    description: "Arquitetura pronta para expansão via OpenCode com chave privada no servidor.",
    secretEnvHint: "OPENAI_API_KEY",
  },
  {
    key: "anthropic",
    name: "Anthropic Claude (Chave Própria)",
    defaultModel: "claude-sonnet-4",
    status: "ready_for_backend",
    description: "Arquitetura pronta para roteamento de modelos Claude no backend.",
    secretEnvHint: "ANTHROPIC_API_KEY",
  },
  {
    key: "google_gemini",
    name: "Google Gemini (Chave Própria)",
    defaultModel: "gemini-2.5-pro",
    status: "ready_for_backend",
    description: "Arquitetura pronta para provedor Google AI Studio no servidor.",
    secretEnvHint: "GEMINI_API_KEY",
  },
];

export const FUNNEL_STAGE_LABELS: Record<string, string> = {
  recepcao: "Recepção",
  identificacao: "Identificação",
  apresentacao: "Apresentação",
  beneficios: "Benefícios",
  duvidas: "Dúvidas e Objeções",
  fechamento: "Fechamento",
  checkout: "Checkout",
  venda_concluida: "Venda Concluída",
};

export const CONVERSATION_STATUS_LABELS: Record<string, string> = {
  em_atendimento: "Em atendimento",
  aguardando: "Aguardando",
  finalizada: "Finalizada",
};
