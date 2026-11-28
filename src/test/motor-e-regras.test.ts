import { webcrypto } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { buildMeellSystemPrompt } from "@/modules/ai/prompt-builder";
import { parseWebhookPayload, verifyWebhookSignatureAsync } from "@/modules/whatsapp/cloud-api";
import { buildPixPayload, pixCrc16 } from "@/modules/pix/pix";
import { verifyPixWebhookSignature } from "@/modules/pix/gateway.server";
import { createSevenStageSalesSteps } from "@/modules/scripts/templates";
import { computeDashboardMetrics } from "@/modules/dashboard/metrics";
import {
  isFollowUpDue,
  readLastRuns,
  renderFollowUpTemplate,
  shouldRunFollowUp,
  withLastRun,
  canSendOnWhatsAppWindow,
  type FollowUpCandidate,
  type FollowUpRule,
} from "@/modules/automations/followups";
import { formatBRL, sanitizeFileName } from "@/lib/storage";

const personality = {
  assistant_name: "Meell IA",
  tone_of_voice: "acolhedor_consultivo",
  formality_level: "equilibrado",
  communication_style: "humanizado_persuasivo",
  emoji_usage: "moderado",
  response_length: "medio",
  initial_greeting: "Olá!",
  product_presentation_style: "Benefícios reais",
  objection_handling_style: "Empatia e transparência",
  prohibited_behaviors: "Nunca inventar preços",
  custom_instructions: "",
};

describe("Motor Meell IA", () => {
  it("usa apenas catálogo e conhecimento reais no prompt", () => {
    const prompt = buildMeellSystemPrompt({
      businessName: "Loja Real",
      personality,
      products: [
        {
          id: "prod-1",
          name: "Curso Real",
          description: "Conteúdo cadastrado",
          benefits: ["Acesso imediato"],
          price: 199.9,
          promo_price: 149.9,
          target_audience: "Iniciantes",
          faqs: [{ question: "Tem prazo?", answer: "Não." }],
          checkout_url: "https://exemplo.com/checkout",
          presentation_url: "",
          demo_url: "",
          materials_url: "",
        },
      ],
      plans: [],
      pixConfig: null,
      knowledge: [
        {
          title: "Política",
          category: "politica",
          content: "Reembolso em 7 dias",
          external_url: null,
          file_name: null,
        },
      ],
      script: null,
      customerContext: {
        customerName: "Maria",
        funnelStage: "duvidas",
        interestSummary: "Curso Real",
        notes: "Prefere pix",
      },
    });

    expect(prompt).toContain("Loja Real");
    expect(prompt).toContain("Curso Real");
    expect(prompt).toContain("De R$ 199.90 por R$ 149.90");
    expect(prompt).toContain("149.90");
    expect(prompt).toContain("https://exemplo.com/checkout");
    expect(prompt).toContain("Reembolso em 7 dias");
    expect(prompt).toContain("Maria");
    expect(prompt).toContain("NUNCA invente preços");
  });

  it("não inventa produtos quando o catálogo está vazio", () => {
    const prompt = buildMeellSystemPrompt({
      businessName: "Loja Real",
      personality,
      products: [],
      plans: [],
      pixConfig: null,
      knowledge: [],
      script: null,
      customerContext: {
        customerName: "Ana",
        funnelStage: "recepcao",
        interestSummary: "",
        notes: "",
      },
    });
    expect(prompt).toContain("Nenhum produto cadastrado");
    expect(prompt).toContain("Não invente produtos nem preços");
  });

  it("cria roteiro de 7 etapas em ordem", () => {
    const steps = createSevenStageSalesSteps();
    expect(steps).toHaveLength(7);
    expect(steps.map((s) => s.order)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(steps.at(-1)?.stage_type).toBe("checkout");
  });
});

describe("Métricas reais", () => {
  it("retorna zeros quando não há dados", () => {
    const metrics = computeDashboardMetrics([], new Date("2026-11-28T12:00:00Z"));
    expect(metrics.totalConversations).toBe(0);
    expect(metrics.totalRevenue).toBe(0);
    expect(metrics.conversionRate).toBe(0);
    expect(metrics.dailySeries).toHaveLength(7);
    expect(metrics.dailySeries.every((d) => d.conversas === 0 && d.vendas === 0)).toBe(true);
  });

  it("calcula receita e conversão apenas a partir de vendas marcadas", () => {
    const metrics = computeDashboardMetrics(
      [
        {
          id: "1",
          status: "finalizada",
          funnel_stage: "venda_concluida",
          sale_closed: true,
          sale_value: "100.50",
          potential_value: "0",
          sale_closed_at: "2026-11-28T10:00:00Z",
          created_at: "2026-11-28T09:00:00Z",
          customer_name: "A",
        },
        {
          id: "2",
          status: "em_atendimento",
          funnel_stage: "duvidas",
          sale_closed: false,
          sale_value: null,
          potential_value: "50",
          sale_closed_at: null,
          created_at: "2026-11-28T11:00:00Z",
          customer_name: "B",
        },
      ],
      new Date("2026-11-28T12:00:00Z"),
    );
    expect(metrics.totalRevenue).toBe(100.5);
    expect(metrics.conversionRate).toBe(50);
    expect(metrics.pipelineValue).toBe(50);
    expect(metrics.dailySeries.find((d) => d.dateKey === "2026-11-28")?.vendas).toBe(1);
  });
});

const rule: FollowUpRule = {
  id: "r1",
  automationType: "follow_up",
  name: "Follow-up",
  delayMinutes: 60,
  messageTemplate: "Oi {{ nome }}, tudo bem?",
  isEnabled: true,
  config: {},
};
const candidate: FollowUpCandidate = {
  conversationId: "c1",
  userId: "u1",
  lastMessageAt: "2026-11-28T08:00:00Z",
  status: "em_atendimento",
  channel: "simulacao_interna",
  customerName: "Maria",
  customerPhone: "5511999999999",
  aiAutoEnabled: true,
};
const now = new Date("2026-11-28T10:00:00Z");

describe("Follow-ups", () => {
  it("respeita atraso, status e automação desativada", () => {
    expect(isFollowUpDue(rule, candidate, now)).toBe(true);
    expect(isFollowUpDue(rule, { ...candidate, status: "finalizada" }, now)).toBe(false);
    expect(isFollowUpDue({ ...rule, isEnabled: false }, candidate, now)).toBe(false);
    expect(isFollowUpDue(rule, { ...candidate, lastMessageAt: "2026-11-28T09:30:00Z" }, now)).toBe(
      false,
    );
  });

  it("não repete follow-up sem nova mensagem", () => {
    const configured = { ...rule, config: withLastRun({}, "c1", "2026-11-28T09:00:00Z") };
    expect(readLastRuns(configured.config)["c1"]).toBe("2026-11-28T09:00:00Z");
    expect(shouldRunFollowUp(configured, candidate, now)).toBe(false);
    const afterNewMessage = new Date("2026-11-28T10:30:00Z");
    expect(
      shouldRunFollowUp(
        configured,
        { ...candidate, lastMessageAt: "2026-11-28T09:30:00Z" },
        afterNewMessage,
      ),
    ).toBe(true);
  });

  it("personaliza o modelo e aplica a janela de 24h", () => {
    expect(renderFollowUpTemplate(rule.messageTemplate, "Maria")).toBe("Oi Maria, tudo bem?");
    expect(canSendOnWhatsAppWindow("2026-11-28T08:00:00Z", now)).toBe(true);
    expect(canSendOnWhatsAppWindow("2026-11-26T08:00:00Z", now)).toBe(false);
  });
});

describe("Utilitários", () => {
  it("sanitiza nomes de arquivo e formata BRL", () => {
    expect(sanitizeFileName("Foto áudio/legal?.png")).toMatch(/^[a-zA-Z0-9._-]+$/);
    expect(formatBRL("10.5")).toContain("10,50");
    expect(formatBRL(null)).toBe("R$ 0,00");
  });
});

describe("WhatsApp Cloud API", () => {
  it("valida assinatura HMAC e extrai mensagens do payload real", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const body = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "123456789" },
                contacts: [{ wa_id: "5511999999999", profile: { name: "Maria" } }],
                messages: [
                  {
                    id: "wamid.1",
                    from: "5511999999999",
                    type: "text",
                    timestamp: "1764288000",
                    text: { body: "Oi, quero saber mais" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const key = await webcrypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("segredo"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signatureBytes = new Uint8Array(
      await webcrypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
    );
    const hex = Array.from(signatureBytes)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");

    expect(await verifyWebhookSignatureAsync(body, `sha256=${hex}`, "segredo")).toBe(true);
    expect(await verifyWebhookSignatureAsync(body, "sha256=invalido", "segredo")).toBe(false);
    expect(await verifyWebhookSignatureAsync(body, `sha256=${hex}`, "outro")).toBe(false);

    const [parsed] = parseWebhookPayload(JSON.parse(body));
    expect(parsed?.customerName).toBe("Maria");
    expect(parsed?.text).toBe("Oi, quero saber mais");
    expect(parsed?.businessPhoneId).toBe("123456789");
    vi.unstubAllGlobals();
  });
});

describe("PIX como fechamento padrão", () => {
  it("gera BR Code com valor, chave e CRC válidos", () => {
    const code = buildPixPayload({
      keyType: "email",
      pixKey: "pagamento@exemplo.com",
      beneficiaryName: "Loja Acao",
      city: "Sao Paulo",
      amount: 49.9,
      txid: "ABC123",
    });
    expect(code.startsWith("000201")).toBe(true);
    expect(code).toContain("br.gov.bcb.pix");
    expect(code).toContain("pagamento@exemplo.com");
    expect(code).toContain("5303986");
    expect(code).toContain("540549.90");
    expect(code.slice(-4)).toBe(pixCrc16(code.slice(0, -4)));
  });

  it("coloca o PIX e os planos reais no prompt e nunca inventa chave", () => {
    const prompt = buildMeellSystemPrompt({
      businessName: "Loja Real",
      personality,
      products: [],
      plans: [
        {
          id: "plan-1",
          productId: "prod-1",
          name: "Mensal",
          description: "Acesso por 30 dias",
          price: 99.9,
          promoPrice: 79.9,
          checkoutUrl: "https://exemplo.com/checkout",
          keyType: "email",
          pixKey: "pix@exemplo.com",
          beneficiaryName: "Loja Real",
        },
      ],
      pixConfig: {
        keyType: "email",
        pixKey: "pix@exemplo.com",
        beneficiaryName: "Loja Real",
        bankName: "Banco Real",
        city: "Sao Paulo",
        instructions: "Enviar comprovante",
        provider: "static",
        isEnabled: true,
      },
      knowledge: [],
      script: null,
      customerContext: {
        customerName: "Maria",
        funnelStage: "fechamento",
        interestSummary: "Plano Mensal",
        notes: "",
      },
    });
    expect(prompt).toContain("PIX OFICIAL DA LOJA");
    expect(prompt).toContain("pix@exemplo.com");
    expect(prompt).toContain("Mensal");
    expect(prompt).toContain("wantsPixKey = true");
    expect(prompt).toContain("NUNCA afirme que o pagamento foi aprovado");
  });

  it("valida a assinatura HMAC do webhook do gateway PIX", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const body = JSON.stringify({ external_id: "abc", status: "paid" });
    const key = await webcrypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("segredo-pix"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const bytes = new Uint8Array(
      await webcrypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
    );
    const hex = Array.from(bytes)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    expect(await verifyPixWebhookSignature(body, `sha256=${hex}`, "segredo-pix")).toBe(true);
    expect(await verifyPixWebhookSignature(body, "sha256=invalido", "segredo-pix")).toBe(false);
    vi.unstubAllGlobals();
  });
});
