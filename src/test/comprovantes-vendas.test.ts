import { describe, expect, it } from "vitest";

import {
  EMPTY_EXTRACTION,
  evaluateReceipt,
  isReceiptDateValid,
  normalizeComparisonText,
  parseReceiptAmount,
  parseReceiptExtraction,
  receiptExtension,
  sha256Hex,
  type ReceiptExpectation,
} from "@/modules/receipts/receipts";

const expectation: ReceiptExpectation = {
  amount: 49.9,
  beneficiaryName: "Meell Criativa",
  chargeStatus: "pending",
  duplicateFile: false,
  duplicateTransaction: false,
};

const validExtraction = {
  ...EMPTY_EXTRACTION,
  amount: 49.9,
  paid_at: "2026-11-28T12:00:00Z",
  beneficiary_name: "MEELL CRIATIVA LTDA",
  payer_name: "Maria Silva",
  bank_name: "Banco Real",
  transaction_id: "E2E123",
  confidence: 0.95,
};

describe("Comprovantes PIX", () => {
  it("normaliza valores em reais e textos de comparação", () => {
    expect(parseReceiptAmount("R$ 49,90")).toBe(49.9);
    expect(parseReceiptAmount("1.234,56")).toBe(1234.56);
    expect(parseReceiptAmount("49.90")).toBe(49.9);
    expect(parseReceiptAmount("abc")).toBeNull();
    expect(normalizeComparisonText("Méell Criativa!")).toBe("meellcriativa");
    expect(receiptExtension("application/pdf", "comprovante.pdf")).toBe("pdf");
  });

  it("faz parse seguro da resposta estruturada da IA", () => {
    const parsed = parseReceiptExtraction(
      JSON.stringify({ ...validExtraction, amount: "49,90", confidence: "0.9" }),
    );
    expect(parsed.amount).toBe(49.9);
    expect(parsed.confidence).toBe(0.9);
    expect(parseReceiptExtraction("not json").amount).toBeNull();
  });

  it("valida a data do comprovante", () => {
    const now = new Date("2026-11-28T12:05:00Z");
    expect(isReceiptDateValid("2026-11-28T12:00:00Z", now)).toBe(true);
    expect(isReceiptDateValid("2026-11-28T12:20:00Z", now)).toBe(false);
    expect(isReceiptDateValid("2026-01-01T12:00:00Z", now)).toBe(false);
  });

  it("encaminha para verificação financeira quando a leitura é consistente", () => {
    const result = evaluateReceipt(validExtraction, expectation, new Date("2026-11-28T12:10:00Z"));
    expect(result.recommendation).toBe("verify_financial");
    expect(result.checks.every((check) => check.ok)).toBe(true);
  });

  it("rejeita valor divergente, beneficiário divergente e reutilização", () => {
    const result = evaluateReceipt(
      {
        ...validExtraction,
        amount: 20,
        beneficiary_name: "Outra Pessoa",
        transaction_id: "E2E123",
      },
      { ...expectation, duplicateTransaction: true },
      new Date("2026-11-28T12:10:00Z"),
    );
    expect(result.recommendation).toBe("reject");
    expect(result.checks.find((check) => check.key === "amount")?.ok).toBe(false);
    expect(result.checks.find((check) => check.key === "beneficiary")?.ok).toBe(false);
    expect(result.checks.find((check) => check.key === "duplicate_transaction")?.ok).toBe(false);
  });

  it("encaminha para análise humana quando a confiança é baixa", () => {
    const result = evaluateReceipt(
      { ...validExtraction, confidence: 0.4, inconsistencies: ["imagem recortada"] },
      expectation,
      new Date("2026-11-28T12:10:00Z"),
    );
    expect(result.recommendation).toBe("review");
    expect(result.reasons.join(" ")).toContain("recortada");
  });

  it("gera hash estável para impedir reutilização do mesmo arquivo", async () => {
    const first = await sha256Hex(new TextEncoder().encode("comprovante"));
    const second = await sha256Hex(new TextEncoder().encode("comprovante"));
    expect(first).toBe(second);
    expect(first).toHaveLength(64);
  });
});
