/**
 * Regras puras de comprovantes PIX — usadas no navegador e no servidor.
 * Nenhuma decisão aqui aprova um pagamento: a confirmação financeira é sempre
 * feita pelo gateway/webhook ou por validação administrativa explícita.
 */

export const RECEIPT_STATUSES = [
  "awaiting_receipt",
  "receipt_received",
  "analyzing",
  "awaiting_financial_confirmation",
  "confirmed",
  "rejected",
  "awaiting_human_review",
] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  awaiting_receipt: "Aguardando comprovante",
  receipt_received: "Comprovante recebido",
  analyzing: "Em análise",
  awaiting_financial_confirmation: "Aguardando confirmação financeira",
  confirmed: "Pagamento confirmado",
  rejected: "Pagamento recusado",
  awaiting_human_review: "Aguardando análise humana",
};

export const SALE_REGISTRATION_STATUSES = ["pending", "registered", "access_sent"] as const;
export type SaleRegistrationStatus = (typeof SALE_REGISTRATION_STATUSES)[number];

export const SALE_REGISTRATION_LABELS: Record<SaleRegistrationStatus, string> = {
  pending: "Cadastro pendente",
  registered: "Cadastro realizado",
  access_sent: "Acesso enviado",
};

export interface ReceiptExtraction {
  amount: number | null;
  currency: string;
  paid_at: string | null;
  date_text: string;
  payer_name: string;
  beneficiary_name: string;
  bank_name: string;
  transaction_id: string;
  auth_code: string;
  confidence: number;
  inconsistencies: string[];
  notes: string;
}

export const EMPTY_EXTRACTION: ReceiptExtraction = {
  amount: null,
  currency: "BRL",
  paid_at: null,
  date_text: "",
  payer_name: "",
  beneficiary_name: "",
  bank_name: "",
  transaction_id: "",
  auth_code: "",
  confidence: 0,
  inconsistencies: [],
  notes: "",
};

export function normalizeComparisonText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Converte valores como "R$ 49,90", "49.90" ou 49.9 em número. */
export function parseReceiptAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[^\d,.-]/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function parseReceiptConfidence(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(1, Math.max(0, parsed));
}

/** Faz o parse da resposta estruturada da IA sem confiar no formato. */
export function parseReceiptExtraction(raw: string | null | undefined): ReceiptExtraction {
  if (!raw) return { ...EMPTY_EXTRACTION };
  try {
    const parsed = JSON.parse(raw) as Partial<ReceiptExtraction>;
    const inconsistencies = Array.isArray(parsed.inconsistencies)
      ? parsed.inconsistencies
          .filter((item): item is string => typeof item === "string")
          .slice(0, 12)
      : [];
    return {
      amount: parseReceiptAmount(parsed.amount),
      currency: typeof parsed.currency === "string" ? parsed.currency.slice(0, 8) : "BRL",
      paid_at: typeof parsed.paid_at === "string" ? parsed.paid_at : null,
      date_text: typeof parsed.date_text === "string" ? parsed.date_text.slice(0, 120) : "",
      payer_name: typeof parsed.payer_name === "string" ? parsed.payer_name.slice(0, 160) : "",
      beneficiary_name:
        typeof parsed.beneficiary_name === "string" ? parsed.beneficiary_name.slice(0, 160) : "",
      bank_name: typeof parsed.bank_name === "string" ? parsed.bank_name.slice(0, 120) : "",
      transaction_id:
        typeof parsed.transaction_id === "string" ? parsed.transaction_id.slice(0, 120) : "",
      auth_code: typeof parsed.auth_code === "string" ? parsed.auth_code.slice(0, 120) : "",
      confidence: parseReceiptConfidence(parsed.confidence),
      inconsistencies,
      notes: typeof parsed.notes === "string" ? parsed.notes.slice(0, 600) : "",
    };
  } catch {
    return { ...EMPTY_EXTRACTION, notes: "Não foi possível ler a resposta da IA." };
  }
}

export interface ReceiptExpectation {
  amount: number;
  beneficiaryName: string;
  chargeStatus: string;
  duplicateFile: boolean;
  duplicateTransaction: boolean;
}

export interface ReceiptCheck {
  key:
    | "amount"
    | "beneficiary"
    | "date"
    | "pending_charge"
    | "duplicate_file"
    | "duplicate_transaction"
    | "confidence"
    | "inconsistencies";
  ok: boolean;
  detail: string;
}

export interface ReceiptEvaluation {
  checks: ReceiptCheck[];
  recommendation: "verify_financial" | "review" | "reject";
  reasons: string[];
}

export function isReceiptDateValid(value: string | null, now = new Date()): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const diffMinutes = (now.getTime() - date.getTime()) / 60_000;
  return diffMinutes >= -5 && diffMinutes <= 60 * 24 * 30;
}

/**
 * Compara o que a IA leu no comprovante com a cobrança pendente.
 * Mesmo com todos os itens OK, o resultado é "verify_financial": nunca
 * "confirm" — a imagem sozinha não prova que o dinheiro entrou na conta.
 */
export function evaluateReceipt(
  extraction: ReceiptExtraction,
  expected: ReceiptExpectation,
  now = new Date(),
): ReceiptEvaluation {
  const checks: ReceiptCheck[] = [];
  const amountOk =
    extraction.amount != null && Math.abs(extraction.amount - expected.amount) <= 0.01;
  checks.push({
    key: "amount",
    ok: amountOk,
    detail: amountOk
      ? `Valor confere (${extraction.amount?.toFixed(2)}).`
      : `Valor ${extraction.amount != null ? extraction.amount.toFixed(2) : "não identificado"} não confere com ${expected.amount.toFixed(2)}.`,
  });

  const expectedBeneficiary = normalizeComparisonText(expected.beneficiaryName);
  const foundBeneficiary = normalizeComparisonText(extraction.beneficiary_name);
  const beneficiaryOk =
    expectedBeneficiary.length > 0 &&
    foundBeneficiary.length > 0 &&
    (foundBeneficiary.includes(expectedBeneficiary) ||
      expectedBeneficiary.includes(foundBeneficiary));
  checks.push({
    key: "beneficiary",
    ok: beneficiaryOk,
    detail: beneficiaryOk
      ? "Beneficiário confere com o cadastro."
      : "Beneficiário não confere com o cadastro da loja.",
  });

  const dateOk = isReceiptDateValid(extraction.paid_at, now);
  checks.push({
    key: "date",
    ok: dateOk,
    detail: dateOk
      ? "Data do comprovante válida."
      : "Data ausente, inválida, futura ou muito antiga.",
  });

  const pendingOk = expected.chargeStatus === "pending";
  checks.push({
    key: "pending_charge",
    ok: pendingOk,
    detail: pendingOk
      ? "Existe compra pendente vinculada."
      : `A cobrança está ${expected.chargeStatus}, não pendente.`,
  });

  checks.push({
    key: "duplicate_file",
    ok: !expected.duplicateFile,
    detail: expected.duplicateFile
      ? "Este arquivo já foi enviado."
      : "Arquivo ainda não utilizado.",
  });
  checks.push({
    key: "duplicate_transaction",
    ok: !expected.duplicateTransaction,
    detail: expected.duplicateTransaction
      ? "Identificador de transação já utilizado em outra compra."
      : "Identificador de transação não reaproveitado.",
  });

  const confidenceOk = extraction.confidence >= 0.7;
  checks.push({
    key: "confidence",
    ok: confidenceOk,
    detail: confidenceOk
      ? `Confiabilidade da leitura: ${Math.round(extraction.confidence * 100)}%.`
      : `Leitura com baixa confiabilidade (${Math.round(extraction.confidence * 100)}%).`,
  });
  checks.push({
    key: "inconsistencies",
    ok: extraction.inconsistencies.length === 0,
    detail:
      extraction.inconsistencies.length === 0
        ? "Nenhuma inconsistência visual apontada."
        : extraction.inconsistencies.join(" "),
  });

  const blocking = checks.filter(
    (check) =>
      !check.ok &&
      [
        "amount",
        "beneficiary",
        "pending_charge",
        "duplicate_file",
        "duplicate_transaction",
      ].includes(check.key),
  );
  const soft = checks.filter((check) => !check.ok && !blocking.includes(check));
  const recommendation =
    blocking.length > 0 ? "reject" : soft.length > 0 ? "review" : "verify_financial";
  const reasons = [...blocking, ...soft].map((check) => check.detail);
  return { checks, recommendation, reasons };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes as unknown as ArrayBuffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function receiptExtension(mimeType: string, fileName: string): string {
  const fromName = fileName.includes(".") ? fileName.split(".").pop()?.toLowerCase() : "";
  if (fromName && /^[a-z0-9]{2,5}$/.test(fromName)) return fromName;
  if (mimeType.includes("pdf")) return "pdf";
  if (mimeType.includes("png")) return "png";
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  return "bin";
}

export interface PixReceiptCardPayload {
  kind: "pix_receipt";
  receiptId: string;
  status: ReceiptStatus;
  label: string;
  fileName: string;
  amount: number | null;
  transactionId: string;
  evaluation: ReceiptEvaluation | null;
  extraction: ReceiptExtraction | null;
  message: string;
  storagePath?: string;
}

export function serializePixReceiptCard(payload: PixReceiptCardPayload): string {
  return JSON.stringify(payload);
}

export function parsePixReceiptCard(content: string): PixReceiptCardPayload | null {
  try {
    const parsed = JSON.parse(content) as PixReceiptCardPayload;
    return parsed?.kind === "pix_receipt" && typeof parsed.receiptId === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export const RECEIPT_ACCEPTED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export function isAcceptedReceiptMime(mimeType: string): boolean {
  return (RECEIPT_ACCEPTED_MIME as readonly string[]).includes(mimeType.toLowerCase());
}
