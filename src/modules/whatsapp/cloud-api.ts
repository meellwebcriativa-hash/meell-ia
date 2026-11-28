/**
 * WhatsApp Business Cloud API — integração real (sem simulações).
 *
 * As credenciais ficam exclusivamente em variáveis de ambiente do servidor:
 *   WHATSAPP_ACCESS_TOKEN  — token permanente do sistema do Meta
 *   WHATSAPP_APP_SECRET    — usado para validar a assinatura dos webhooks
 *   WHATSAPP_API_VERSION   — opcional (padrão v21.0)
 *
 * Nenhuma chave é enviada ao navegador ou gravada no banco de dados. A tabela
 * integration_configs guarda apenas metadados (ID do número e nome do número).
 */

export const WHATSAPP_CONFIG_SERVICE_KEY = "whatsapp_cloud_api";
export const DEFAULT_WHATSAPP_API_VERSION = "v21.0";

export interface WhatsAppCredentials {
  accessToken: string;
  apiVersion?: string;
}

export interface WhatsAppSendResult {
  messageId: string;
}

export function hasWhatsAppServerCredentials(): boolean {
  return Boolean(
    process.env["WHATSAPP_ACCESS_TOKEN"]?.trim() && process.env["WHATSAPP_APP_SECRET"]?.trim(),
  );
}

export function getWhatsAppCredentials(): WhatsAppCredentials | null {
  const token = process.env["WHATSAPP_ACCESS_TOKEN"]?.trim();
  if (!token) return null;
  return {
    accessToken: token,
    apiVersion: (
      process.env["WHATSAPP_API_VERSION"]?.trim() || DEFAULT_WHATSAPP_API_VERSION
    ).replace(/^\/+|\/+$/g, ""),
  };
}

function graphUrl(creds: WhatsAppCredentials, path: string): string {
  return `https://graph.facebook.com/${creds.apiVersion ?? DEFAULT_WHATSAPP_API_VERSION}/${path.replace(/^\/+/, "")}`;
}

export interface WhatsAppMediaDownload {
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
}

/** Baixa mídia recebida pela Cloud API para análise privada no servidor. */
export async function downloadWhatsAppMedia(
  creds: WhatsAppCredentials,
  mediaId: string,
): Promise<WhatsAppMediaDownload> {
  const metadataResponse = await fetch(
    graphUrl(creds, `${encodeURIComponent(mediaId)}?fields=url,mime_type,filename`),
    { headers: { Authorization: `Bearer ${creds.accessToken}` } },
  );
  if (!metadataResponse.ok) {
    throw new Error(`Falha ao ler mídia da WhatsApp API (HTTP ${metadataResponse.status}).`);
  }
  const metadata = (await metadataResponse.json()) as {
    url?: string;
    mime_type?: string;
    filename?: string;
  };
  if (!metadata.url) throw new Error("A WhatsApp API não devolveu URL para a mídia.");

  const mediaResponse = await fetch(metadata.url, {
    headers: { Authorization: `Bearer ${creds.accessToken}` },
  });
  if (!mediaResponse.ok) {
    throw new Error(`Falha ao baixar mídia da WhatsApp API (HTTP ${mediaResponse.status}).`);
  }
  const bytes = new Uint8Array(await mediaResponse.arrayBuffer());
  if (bytes.byteLength > 25 * 1024 * 1024) {
    throw new Error("Comprovante muito grande (limite de 25 MB).");
  }
  return {
    bytes,
    mimeType: metadata.mime_type ?? "application/octet-stream",
    fileName: metadata.filename ?? mediaId,
  };
}

/** Verificação HMAC exigida pela Meta para autenticar o POST do webhook (fail-closed). */
export async function verifyWebhookSignatureAsync(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): Promise<boolean> {
  if (!signatureHeader || !appSecret) return false;
  const match = /^sha256=([a-f0-9]{64})$/i.exec(signatureHeader.trim());
  const hex = match?.[1];
  if (!hex) return false;
  const cryptoObject = globalThis.crypto;
  if (!cryptoObject?.subtle) return false;
  try {
    const key = await cryptoObject.subtle.importKey(
      "raw",
      new TextEncoder().encode(appSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const expected = hexToBytes(hex);
    return await cryptoObject.subtle.verify(
      "HMAC",
      key,
      expected,
      new TextEncoder().encode(rawBody),
    );
  } catch {
    return false;
  }
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export interface VerifiedPhoneNumber {
  id: string;
  display_phone_number: string;
  verified_name?: string;
}

/** Consulta real ao Graph API. Falha nunca é reportada como sucesso. */
export async function fetchVerifiedPhoneNumber(
  creds: WhatsAppCredentials,
  phoneNumberId: string,
): Promise<VerifiedPhoneNumber> {
  if (!/^\d{6,}$/.test(phoneNumberId)) {
    throw new Error("ID do número inválido. Use o Phone Number ID do WhatsApp Manager.");
  }
  const res = await fetch(graphUrl(creds, phoneNumberId), {
    headers: { Authorization: `Bearer ${creds.accessToken}` },
  });
  const payload = (await res.json().catch(() => null)) as {
    id?: string;
    display_phone_number?: string;
    verified_name?: string;
    error?: { message?: string };
  } | null;
  if (!res.ok || !payload?.id) {
    throw new Error(
      `Falha ao validar o número no Meta: ${payload?.error?.message ?? `HTTP ${res.status}`}`,
    );
  }
  return {
    id: payload.id,
    display_phone_number: payload.display_phone_number ?? "",
    ...(payload.verified_name ? { verified_name: payload.verified_name } : {}),
  };
}

export interface OutboundWhatsAppMessage {
  to: string;
  type: "text" | "image" | "document" | "audio" | "video";
  text?: { body: string; preview_url?: boolean };
  media?: { id?: string; link?: string; caption?: string; filename?: string };
}

/** Envio real via Graph API. Lança erro com a mensagem do Meta quando houver falha. */
export async function sendWhatsAppMessage(
  creds: WhatsAppCredentials,
  phoneNumberId: string,
  message: OutboundWhatsAppMessage,
): Promise<WhatsAppSendResult> {
  const body: Record<string, unknown> = {
    messaging_product: "whatsapp",
    to: message.to.replace(/\D/g, ""),
    type: message.type,
  };
  if (message.type === "text") {
    body["text"] = { body: message.text?.body ?? "", preview_url: true };
  } else {
    body[message.type] = {
      ...(message.media?.id ? { id: message.media.id } : { link: message.media?.link ?? "" }),
      ...(message.media?.caption ? { caption: message.media.caption } : {}),
      ...(message.type === "document" && message.media?.filename
        ? { filename: message.media.filename }
        : {}),
    };
  }

  const res = await fetch(graphUrl(creds, `${phoneNumberId}/messages`), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload = (await res.json().catch(() => null)) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string };
  } | null;
  if (!res.ok || !payload?.messages?.[0]?.id) {
    throw new Error(
      `Falha ao enviar pelo WhatsApp: ${payload?.error?.message ?? `HTTP ${res.status}`}`,
    );
  }
  return { messageId: payload.messages[0].id };
}

export interface InboundWhatsAppMessage {
  userPhone: string;
  customerName: string;
  businessPhoneId: string;
  providerMessageId: string;
  type: string;
  text: string;
  mediaId?: string;
  mediaName?: string;
  timestamp: string;
}

/** Extrai mensagens do payload real do webhook da Cloud API. */
export function parseWebhookPayload(payload: unknown): InboundWhatsAppMessage[] {
  const entries = (payload as { entry?: unknown })?.entry;
  if (!Array.isArray(entries)) return [];
  const messages: InboundWhatsAppMessage[] = [];
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as { value?: unknown })?.value as
        | {
            metadata?: { phone_number_id?: string };
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<{
              id?: string;
              from?: string;
              type?: string;
              timestamp?: string;
              text?: { body?: string };
              image?: { id?: string; caption?: string };
              video?: { id?: string; caption?: string };
              audio?: { id?: string };
              document?: { id?: string; filename?: string; caption?: string };
              button?: { text?: string };
              interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
            }>;
          }
        | undefined;
      const phoneNumberId = value?.metadata?.phone_number_id;
      if (!phoneNumberId || !Array.isArray(value?.messages)) continue;
      for (const msg of value.messages) {
        if (!msg?.id || !msg.from) continue;
        const media =
          msg.type === "image"
            ? msg.image
            : msg.type === "video"
              ? msg.video
              : msg.type === "audio"
                ? msg.audio
                : msg.type === "document"
                  ? msg.document
                  : undefined;
        const text =
          msg.text?.body ??
          msg.button?.text ??
          msg.interactive?.button_reply?.title ??
          msg.interactive?.list_reply?.title ??
          (msg.type === "image" ? msg.image?.caption : undefined) ??
          (msg.type === "video" ? msg.video?.caption : undefined) ??
          (msg.type === "document" ? msg.document?.caption : undefined) ??
          "";
        const contact = value?.contacts?.find((c) => c.wa_id === msg.from);
        messages.push({
          userPhone: msg.from,
          customerName: contact?.profile?.name ?? "",
          businessPhoneId: phoneNumberId,
          providerMessageId: msg.id,
          type: msg.type ?? "text",
          text,
          ...(media?.id ? { mediaId: media.id } : {}),
          ...(msg.type === "document" && msg.document?.filename
            ? { mediaName: msg.document.filename }
            : {}),
          timestamp: msg.timestamp
            ? new Date(Number(msg.timestamp) * 1000).toISOString()
            : new Date().toISOString(),
        });
      }
    }
  }
  return messages;
}
