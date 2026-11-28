/**
 * Adaptador genérico para gateways de PIX dinâmico.
 * Nenhuma credencial é exposta ao navegador: tudo vem de variáveis de ambiente do servidor.
 *
 * Variáveis aceitas:
 *   PIX_GATEWAY_URL            — URL base do provedor
 *   PIX_GATEWAY_TOKEN          — token/bearer do provedor
 *   PIX_GATEWAY_WEBHOOK_SECRET — segredo HMAC dos webhooks
 *   PIX_GATEWAY_PROVIDER       — rótulo opcional para relatórios
 */

export interface PixGatewayChargeInput {
  amount: number;
  externalId: string;
  productName: string;
  planName: string;
  customerName: string;
  beneficiaryName: string;
  pixKey: string;
  keyType: string;
  description: string;
}

export interface PixGatewayChargeResult {
  externalId?: string | undefined;
  copyPaste?: string | undefined;
  qrCode?: string | undefined;
  status?: string | undefined;
  expiresAt?: string | null | undefined;
  provider: string;
}

export function hasPixGatewayCredentials(): boolean {
  return Boolean(
    process.env["PIX_GATEWAY_URL"]?.trim() && process.env["PIX_GATEWAY_TOKEN"]?.trim(),
  );
}

export function hasPixWebhookSecret(): boolean {
  return Boolean(process.env["PIX_GATEWAY_WEBHOOK_SECRET"]?.trim());
}

export function pixGatewayProviderName(): string {
  return process.env["PIX_GATEWAY_PROVIDER"]?.trim() || "gateway-pix";
}

function pickString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  return undefined;
}

export async function createGatewayPixCharge(
  input: PixGatewayChargeInput,
): Promise<PixGatewayChargeResult> {
  const baseUrl = process.env["PIX_GATEWAY_URL"]?.trim();
  const token = process.env["PIX_GATEWAY_TOKEN"]?.trim();
  if (!baseUrl || !token) {
    throw new Error(
      "Gateway PIX selecionado, mas PIX_GATEWAY_URL/PIX_GATEWAY_TOKEN não estão configurados no servidor.",
    );
  }

  const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/charges`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: input.amount,
      currency: "BRL",
      external_id: input.externalId,
      description: `${input.productName}${input.planName ? ` — ${input.planName}` : ""}`.slice(
        0,
        140,
      ),
      customer_name: input.customerName,
      beneficiary_name: input.beneficiaryName,
      key_type: input.keyType,
      pix_key: input.pixKey,
      additional_instructions: input.description,
    }),
  });

  const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok) {
    const message =
      payload && typeof payload["message"] === "string"
        ? payload["message"]
        : `HTTP ${response.status}`;
    throw new Error(`Falha ao criar cobrança no gateway PIX: ${message}`);
  }

  const data =
    payload && typeof payload["data"] === "object" && payload["data"] != null
      ? (payload["data"] as Record<string, unknown>)
      : (payload ?? {});

  return {
    externalId:
      pickString(data["external_id"]) ??
      pickString(data["externalId"]) ??
      pickString(data["id"]) ??
      input.externalId,
    copyPaste:
      pickString(data["copy_paste"]) ??
      pickString(data["copyPaste"]) ??
      pickString(data["brcode"]) ??
      pickString(data["pix_code"]),
    qrCode:
      pickString(data["qr_code"]) ??
      pickString(data["qrCode"]) ??
      pickString(data["qr_code_url"]) ??
      pickString(data["qr_image"]),
    status: pickString(data["status"]),
    expiresAt: pickString(data["expires_at"]) ?? pickString(data["expiresAt"]) ?? null,
    provider: pixGatewayProviderName(),
  };
}

export interface GatewayChargeVerification {
  configured: boolean;
  status: string | null;
  paid: boolean;
  reference: string;
}

/**
 * Consulta o status real da cobrança no gateway. É esta checagem financeira —
 * e não a imagem do comprovante — que pode autorizar a confirmação automática.
 */
export async function queryGatewayPixCharge(
  externalId: string,
): Promise<GatewayChargeVerification> {
  const baseUrl = process.env["PIX_GATEWAY_URL"]?.trim();
  const token = process.env["PIX_GATEWAY_TOKEN"]?.trim();
  if (!baseUrl || !token || !externalId) {
    return { configured: false, status: null, paid: false, reference: externalId };
  }
  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}/charges/${encodeURIComponent(externalId)}`,
    { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } },
  );
  const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok) {
    throw new Error(`Falha ao consultar o gateway PIX: HTTP ${response.status}`);
  }
  const data =
    payload && typeof payload["data"] === "object" && payload["data"] != null
      ? (payload["data"] as Record<string, unknown>)
      : (payload ?? {});
  const status =
    pickString(data["status"]) ??
    pickString(data["payment_status"]) ??
    pickString(payload?.["status"]) ??
    null;
  const normalized = status?.toLowerCase() ?? "";
  return {
    configured: true,
    status,
    paid: ["paid", "approved", "confirmed", "concluido", "pago"].includes(normalized),
    reference: pickString(data["external_id"]) ?? pickString(data["id"]) ?? externalId,
  };
}

/** HMAC SHA-256 do webhook do gateway, em hex ou base64. */
export async function verifyPixWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): Promise<boolean> {
  if (!signatureHeader || !secret || !globalThis.crypto?.subtle) return false;
  const raw = signatureHeader.trim().replace(/^sha256=/i, "");
  if (!raw) return false;
  try {
    const key = await globalThis.crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const bytes = /^[a-f0-9]{64}$/i.test(raw) ? hexToBytes(raw) : base64ToBytes(raw);
    if (bytes.byteLength === 0) return false;
    return await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      bytes,
      new TextEncoder().encode(rawBody),
    );
  } catch {
    return false;
  }
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  try {
    const binary = atob(base64);
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return new Uint8Array(new ArrayBuffer(0));
  }
}
