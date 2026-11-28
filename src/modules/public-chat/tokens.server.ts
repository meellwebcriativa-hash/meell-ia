/**
 * Tokens e sessões do chat público — somente servidor.
 * Nunca importar este arquivo em componentes de interface.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { CHAT_TOKEN_PREFIX } from "./validation";

export const CHAT_SESSION_COOKIE = "meell_chat_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface ChatSessionPayload {
  conversationId: string;
  userId: string;
  linkId: string;
  expiresAt: number;
}

function sessionSecret(): string {
  const value =
    process.env["PUBLIC_CHAT_SESSION_SECRET"]?.trim() ||
    process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ||
    "";
  if (!value) {
    throw new Error("PUBLIC_CHAT_SESSION_SECRET não configurado no servidor.");
  }
  return value;
}

/** Token com 256 bits de entropia; apenas o hash é gravado no banco. */
export function createChatToken(): string {
  return `${CHAT_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function hashChatToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createChatSession(input: {
  conversationId: string;
  userId: string;
  linkId: string;
}): { value: string; payload: ChatSessionPayload } {
  const payload: ChatSessionPayload = {
    ...input,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  return { value: `${body}.${signature}`, payload };
}

/** Cookie assinado: o navegador nunca envia user_id ou conversation_id confiáveis. */
export function verifyChatSession(value: string | null): ChatSessionPayload | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts as [string, string];
  const expected = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as Partial<ChatSessionPayload>;
    if (
      typeof parsed.conversationId !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.linkId !== "string" ||
      typeof parsed.expiresAt !== "number"
    ) {
      return null;
    }
    if (parsed.expiresAt <= Date.now()) return null;
    return parsed as ChatSessionPayload;
  } catch {
    return null;
  }
}

export function readChatSessionCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === CHAT_SESSION_COOKIE) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

export function chatSessionCookieHeader(value: string, request: Request): string {
  const url = new URL(request.url);
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${CHAT_SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`;
}

export function clearChatSessionCookieHeader(): string {
  return `${CHAT_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
