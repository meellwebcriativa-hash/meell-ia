/**
 * Utilitários puros do PIX — podem ser usados no navegador e no servidor.
 * Nenhuma credencial é lida ou exposta aqui.
 */

export const PIX_KEY_TYPES = ["cpf", "cnpj", "email", "phone", "random"] as const;
export type PixKeyType = (typeof PIX_KEY_TYPES)[number];

export const PIX_PROVIDERS = ["static", "gateway"] as const;
export type PixProvider = (typeof PIX_PROVIDERS)[number];

export const PIX_STATUSES = ["pending", "paid", "expired", "refunded", "cancelled"] as const;
export type PixStatus = (typeof PIX_STATUSES)[number];

export interface PixCardPayload {
  chargeId: string;
  conversationId: string;
  productId: string | null;
  planId: string | null;
  productName: string;
  planName: string;
  amount: number;
  keyType: string;
  pixKey: string;
  beneficiaryName: string;
  bankName: string;
  city: string;
  instructions: string;
  copyPaste: string;
  qrImageUrl?: string;
  status: PixStatus | string;
  method: "static" | "dynamic" | string;
  provider: string;
  expiresAt: string | null;
  paidAt: string | null;
  externalId: string;
}

export const PIX_KEY_TYPE_LABELS: Record<PixKeyType, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  phone: "Celular",
  random: "Chave aleatória",
};

export const PIX_STATUS_LABELS: Record<string, string> = {
  pending: "Aguardando pagamento",
  paid: "Pago e confirmado",
  expired: "Expirado",
  refunded: "Reembolsado",
  cancelled: "Cancelado",
};

export function pixKeyTypeLabel(type: string): string {
  return PIX_KEY_TYPE_LABELS[type as PixKeyType] ?? type.toUpperCase();
}

export function pixStatusLabel(status: string): string {
  return PIX_STATUS_LABELS[status] ?? status;
}

export function normalizePixKey(key: string, type: string): string {
  const trimmed = key.trim();
  if (type === "email") return trimmed.toLowerCase();
  if (type === "cpf" || type === "cnpj" || type === "phone") {
    return trimmed.replace(/\D/g, "");
  }
  return trimmed;
}

export function isValidPixKey(type: string, key: string): boolean {
  const normalized = normalizePixKey(key, type);
  if (!normalized) return false;
  if (type === "email")
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) && normalized.length <= 77;
  if (type === "cpf") return normalized.length === 11;
  if (type === "cnpj") return normalized.length === 14;
  if (type === "phone") return normalized.length >= 10 && normalized.length <= 13;
  return normalized.length <= 77;
}

function asciiText(value: string, maxLength: number): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 .,\-/_]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()
    .slice(0, maxLength);
}

function emvField(id: string, value: string): string {
  const clean = value.slice(0, 99);
  return `${id}${String(clean.length).padStart(2, "0")}${clean}`;
}

/** CRC-16/CCITT-FALSE exigido pelo padrão BR Code do PIX. */
export function pixCrc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export interface BuildPixPayloadInput {
  keyType: string;
  pixKey: string;
  beneficiaryName: string;
  city: string;
  amount: number;
  txid?: string;
  description?: string;
}

/**
 * Gera um BR Code PIX estático com valor fixo e identificador curto.
 * É um código Copia e Cola real, apto a ser lido por qualquer app bancário.
 */
export function buildPixPayload(input: BuildPixPayloadInput): string {
  const key = normalizePixKey(input.pixKey, input.keyType);
  if (!isValidPixKey(input.keyType, key)) {
    throw new Error(`Chave PIX inválida para o tipo ${pixKeyTypeLabel(input.keyType)}.`);
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Valor do PIX deve ser maior que zero.");
  }

  const keyTag =
    input.keyType === "email"
      ? "01"
      : input.keyType === "phone"
        ? "02"
        : input.keyType === "cpf" || input.keyType === "cnpj"
          ? "03"
          : "05";
  const merchantAccount = emvField("00", "br.gov.bcb.pix") + emvField(keyTag, key);
  const txid = asciiText(input.txid || "***", 25) || "***";
  const additional = emvField("05", txid);
  const amount = input.amount.toFixed(2);

  const base =
    emvField("00", "01") +
    emvField("26", merchantAccount) +
    emvField("52", "0000") +
    emvField("53", "986") +
    emvField("54", amount) +
    emvField("58", "BR") +
    emvField("59", asciiText(input.beneficiaryName, 25)) +
    emvField("60", asciiText(input.city || "BRASIL", 15)) +
    emvField("62", additional) +
    "6304";
  return base + pixCrc16(base);
}

export function serializePixCardPayload(payload: PixCardPayload): string {
  return JSON.stringify(payload);
}

export function parsePixCardPayload(content: string | null | undefined): PixCardPayload | null {
  if (!content) return null;
  try {
    const parsed = JSON.parse(content) as Partial<PixCardPayload>;
    if (!parsed.chargeId || !parsed.pixKey || typeof parsed.amount !== "number") return null;
    return parsed as PixCardPayload;
  } catch {
    return null;
  }
}

export function formatPixBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
    .format(Number(value) || 0)
    .replace(/\u00a0/g, " ");
}

export function formatPixExpiry(expiresAt: string | null): string {
  if (!expiresAt) return "Sem expiração definida";
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return "Sem expiração definida";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
