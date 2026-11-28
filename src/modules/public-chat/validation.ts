/** Regras puras dos links públicos de chat — usadas no navegador e no servidor. */

export const CHAT_TOKEN_PREFIX = "pc_";
export const CHAT_TOKEN_PATTERN = /^pc_[A-Za-z0-9_-]{43}$/;
export const CHAT_MESSAGE_MAX_LENGTH = 2000;

export function isValidChatToken(value: unknown): value is string {
  return typeof value === "string" && CHAT_TOKEN_PATTERN.test(value);
}

export interface ChatLinkUsable {
  is_active: boolean;
  revoked_at: string | null;
  expires_at: string | null;
  max_uses: number | null;
  uses_count: number;
}

/** Link só é aceito se estiver ativo, não revogado, dentro da validade e com uso disponível. */
export function isChatLinkUsable(link: ChatLinkUsable, now: Date = new Date()): boolean {
  if (!link.is_active || link.revoked_at) return false;
  if (link.expires_at && new Date(link.expires_at).getTime() <= now.getTime()) return false;
  if (link.max_uses != null && link.uses_count >= link.max_uses) return false;
  return true;
}

/** Texto do visitante: remove caracteres de controle, preserva quebras e limita o tamanho. */
export function cleanChatText(value: unknown, maxLength = CHAT_MESSAGE_MAX_LENGTH): string | null {
  if (typeof value !== "string") return null;
  const cleaned = Array.from(value)
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return (code >= 32 && code !== 127) || code === 10 || code === 9;
    })
    .join("")
    .replace(/\u00A0/g, " ")
    .trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

export interface ChatAttribution {
  campaign?: string;
  ad?: string;
  flow?: string;
}

export interface ChatLinkAttribution {
  campaign_name: string;
  ad_name: string;
  flow_name: string;
}

function firstValue(...values: Array<string | null | undefined>): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 120);
  }
  return "";
}

/** UTMs do anúncio sobrepõem o que foi cadastrado no link; o que sobra vem do link. */
export function mergeChatAttribution(
  link: ChatLinkAttribution,
  utm: ChatAttribution,
): ChatLinkAttribution {
  return {
    campaign_name: firstValue(utm.campaign, link.campaign_name),
    ad_name: firstValue(utm.ad, link.ad_name),
    flow_name: firstValue(utm.flow, link.flow_name),
  };
}

/** Nome exibido na central quando o visitante não informa um nome. */
export function visitorDisplayName(name: unknown, token: string): string {
  const cleaned = typeof name === "string" ? cleanChatText(name, 60) : null;
  if (cleaned) return cleaned;
  const suffix = token.slice(-4).toUpperCase();
  return `Visitante ${suffix}`;
}
