import type { Json } from "@/integrations/supabase/types";

export interface FollowUpCandidate {
  conversationId: string;
  userId: string;
  lastMessageAt: string;
  status: string;
  channel: string;
  customerName: string;
  customerPhone: string;
  aiAutoEnabled: boolean;
}

export interface FollowUpRule {
  id: string;
  automationType: string;
  name: string;
  delayMinutes: number;
  messageTemplate: string;
  isEnabled: boolean;
  config: Json;
}

/** Tipos de automação que podem disparar mensagens para conversas paradas. */
export const FOLLOW_UP_TYPES = [
  "recuperacao_conversa",
  "follow_up",
  "lembrete_pagamento",
  "reativacao_clientes",
] as const;

/** Janela de 24h da Cloud API para mensagens de sessão (fora dela exige template aprovado). */
export const WHATSAPP_SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isFollowUpDue(
  rule: FollowUpRule,
  candidate: FollowUpCandidate,
  now: Date = new Date(),
): boolean {
  if (
    !rule.isEnabled ||
    !FOLLOW_UP_TYPES.includes(rule.automationType as (typeof FOLLOW_UP_TYPES)[number])
  ) {
    return false;
  }
  if (candidate.status === "finalizada" || !candidate.aiAutoEnabled) return false;
  if (
    !rule.messageTemplate.trim() ||
    !Number.isFinite(rule.delayMinutes) ||
    rule.delayMinutes < 0
  ) {
    return false;
  }
  const last = new Date(candidate.lastMessageAt).getTime();
  if (!Number.isFinite(last)) return false;
  return now.getTime() - last >= rule.delayMinutes * 60 * 1000;
}

export function readLastRuns(config: Json): Record<string, string> {
  if (!config || typeof config !== "object" || Array.isArray(config)) return {};
  const raw = (config as Record<string, unknown>)["lastRunByConversation"];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string" && !Number.isNaN(new Date(value).getTime())) out[key] = value;
  }
  return out;
}

export function withLastRun(config: Json, conversationId: string, at: string): Json {
  const base =
    config && typeof config === "object" && !Array.isArray(config)
      ? { ...(config as Record<string, unknown>) }
      : {};
  const lastRuns = readLastRuns(config);
  lastRuns[conversationId] = at;
  return { ...base, lastRunByConversation: lastRuns } as Json;
}

/** Evita reenvio: só dispara novamente após uma nova mensagem da cliente. */
export function shouldRunFollowUp(
  rule: FollowUpRule,
  candidate: FollowUpCandidate,
  now: Date = new Date(),
): boolean {
  if (!isFollowUpDue(rule, candidate, now)) return false;
  const lastRun = readLastRuns(rule.config)[candidate.conversationId];
  if (!lastRun) return true;
  const lastRunTime = new Date(lastRun).getTime();
  const lastMessageTime = new Date(candidate.lastMessageAt).getTime();
  return lastRunTime < lastMessageTime;
}

export function renderFollowUpTemplate(template: string, customerName: string): string {
  return template.replace(/\{\{\s*nome\s*\}\}/gi, customerName.trim() || "cliente").trim();
}

export function canSendOnWhatsAppWindow(lastMessageAt: string, now: Date = new Date()): boolean {
  const last = new Date(lastMessageAt).getTime();
  return Number.isFinite(last) && now.getTime() - last <= WHATSAPP_SESSION_WINDOW_MS;
}
