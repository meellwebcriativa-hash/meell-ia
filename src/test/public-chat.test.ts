import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createChatSession,
  createChatToken,
  hashChatToken,
  verifyChatSession,
} from "@/modules/public-chat/tokens.server";
import {
  cleanChatText,
  isChatLinkUsable,
  isValidChatToken,
  mergeChatAttribution,
  visitorDisplayName,
  type ChatLinkUsable,
} from "@/modules/public-chat/validation";

describe("links públicos de chat", () => {
  beforeEach(() => {
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "chave-de-teste-server-only";
  });

  it("gera tokens opacos e valida o formato", () => {
    const token = createChatToken();
    expect(token).toMatch(/^pc_[A-Za-z0-9_-]{43}$/);
    expect(isValidChatToken(token)).toBe(true);
    expect(isValidChatToken("pc_curto")).toBe(false);
    expect(isValidChatToken("abc")).toBe(false);
    expect(isValidChatToken(null)).toBe(false);
  });

  it("grava apenas o hash do token", () => {
    const token = createChatToken();
    const hash = hashChatToken(token);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain(token);
    expect(hashChatToken(token)).toBe(hash);
    expect(hashChatToken(createChatToken())).not.toBe(hash);
  });

  it("assina a sessão e rejeita adulteração ou expiração", () => {
    const session = createChatSession({
      conversationId: "conv-1",
      userId: "user-1",
      linkId: "link-1",
    });
    expect(verifyChatSession(session.value)).toMatchObject({
      conversationId: "conv-1",
      userId: "user-1",
      linkId: "link-1",
    });
    const [body, signature] = session.value.split(".") as [string, string];
    expect(verifyChatSession(`${body}.${signature.slice(0, -2)}xx`)).toBeNull();
    expect(verifyChatSession("sem-assinatura")).toBeNull();
    expect(verifyChatSession(null)).toBeNull();

    vi.spyOn(Date, "now").mockReturnValue(session.payload.expiresAt + 1);
    expect(verifyChatSession(session.value)).toBeNull();
    vi.restoreAllMocks();
  });

  it("aceita apenas links ativos, não revogados, válidos e com uso disponível", () => {
    const base: ChatLinkUsable = {
      is_active: true,
      revoked_at: null,
      expires_at: null,
      max_uses: null,
      uses_count: 0,
    };
    const now = new Date("2026-11-28T12:00:00Z");
    expect(isChatLinkUsable(base, now)).toBe(true);
    expect(isChatLinkUsable({ ...base, is_active: false }, now)).toBe(false);
    expect(isChatLinkUsable({ ...base, revoked_at: now.toISOString() }, now)).toBe(false);
    expect(isChatLinkUsable({ ...base, expires_at: "2026-11-28T11:59:59Z" }, now)).toBe(false);
    expect(isChatLinkUsable({ ...base, max_uses: 2, uses_count: 2 }, now)).toBe(false);
    expect(isChatLinkUsable({ ...base, max_uses: 3, uses_count: 2 }, now)).toBe(true);
  });

  it("limpa texto do visitante preservando quebras e limitando tamanho", () => {
    expect(cleanChatText("  Olá\u0000 mundo\nquero ajuda  ")).toBe("Olá mundo\nquero ajuda");
    expect(cleanChatText("   ")).toBeNull();
    expect(cleanChatText(null)).toBeNull();
    expect(cleanChatText("a".repeat(3000))).toHaveLength(2000);
  });

  it("UTMs do anúncio sobrepõem a campanha cadastrada no link", () => {
    const merged = mergeChatAttribution(
      { campaign_name: "Campanha interna", ad_name: "Criativo A", flow_name: "bio" },
      { campaign: "Meta — vendas", ad: "", flow: "" },
    );
    expect(merged).toEqual({
      campaign_name: "Meta — vendas",
      ad_name: "Criativo A",
      flow_name: "bio",
    });
  });

  it("nomeia o visitante quando ele não informa nome", () => {
    const token = "pc_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567";
    expect(visitorDisplayName(" Maria ", token)).toBe("Maria");
    expect(visitorDisplayName("", token)).toBe("Visitante 4567");
  });
});
