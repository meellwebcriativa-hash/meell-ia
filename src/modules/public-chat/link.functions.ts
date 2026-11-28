import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createChatToken, hashChatToken } from "./tokens.server";
import { cleanChatText } from "./validation";

export interface PublicChatLinkInfo {
  id: string;
  label: string;
  campaign_name: string;
  ad_name: string;
  flow_name: string;
  is_active: boolean;
  created_at: string;
  uses_count: number;
  expires_at: string | null;
  max_uses: number | null;
}

function requestOrigin(): string {
  const request = getRequest();
  if (!request) return "";
  try {
    return new URL(request.url).origin;
  } catch {
    return "";
  }
}

export const getPublicChatLinkFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PublicChatLinkInfo | null> => {
    const { data, error } = await context.supabase
      .from("public_chat_links")
      .select(
        "id,label,campaign_name,ad_name,flow_name,is_active,created_at,uses_count,expires_at,max_uses",
      )
      .eq("user_id", context.userId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return (data as PublicChatLinkInfo | null) ?? null;
  });

export const createPublicChatLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { label?: string; campaignName?: string; adName?: string; flowName?: string }) => input,
  )
  .handler(async ({ data, context }) => {
    const token = createChatToken();
    const now = new Date().toISOString();

    const revoked = await context.supabase
      .from("public_chat_links")
      .update({ is_active: false, revoked_at: now })
      .eq("user_id", context.userId)
      .eq("is_active", true);
    if (revoked.error) throw revoked.error;

    const { data: created, error } = await context.supabase
      .from("public_chat_links")
      .insert({
        user_id: context.userId,
        token_hash: hashChatToken(token),
        label: cleanChatText(data.label, 60) || "Anúncios",
        campaign_name: cleanChatText(data.campaignName, 120) ?? "",
        ad_name: cleanChatText(data.adName, 120) ?? "",
        flow_name: cleanChatText(data.flowName, 120) ?? "",
      })
      .select("id")
      .single();
    if (error || !created) throw error ?? new Error("Não foi possível criar o link do chat.");

    const origin = requestOrigin();
    const path = `/chat/${token}`;
    return {
      id: created.id,
      token,
      url: origin ? `${origin}${path}` : path,
    };
  });

export const revokePublicChatLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => {
    if (!input?.id) throw new Error("id do link obrigatório.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("public_chat_links")
      .update({ is_active: false, revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("is_active", true)
      .select("id");
    if (error) throw error;
    if (!rows?.length) throw new Error("Link não encontrado ou já revogado.");
    return { revoked: true };
  });
