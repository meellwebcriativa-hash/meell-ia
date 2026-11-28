import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  fetchVerifiedPhoneNumber,
  hasWhatsAppServerCredentials,
  WHATSAPP_CONFIG_SERVICE_KEY,
} from "./cloud-api";

export interface WhatsAppStatus {
  serverConfigured: boolean;
  connected: boolean;
  phoneNumberId: string | null;
  phoneDisplay: string | null;
  status: string | null;
  lastError: string | null;
  connectedAt: string | null;
  logs: Array<{
    id: string;
    event_type: string;
    status: string;
    message: string;
    created_at: string;
  }>;
}

export const whatsappStatusFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Estado real: só reporta conectado se o banco tiver um número validado no Meta.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: config }, { data: connection }, { data: logs }] = await Promise.all([
      supabaseAdmin
        .from("integration_configs")
        .select("endpoint_url, model_name, status, is_enabled")
        .eq("service_key", WHATSAPP_CONFIG_SERVICE_KEY)
        .eq("user_id", context.userId)
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("whatsapp_connections")
        .select("*")
        .eq("user_id", context.userId)
        .maybeSingle(),
      supabaseAdmin
        .from("whatsapp_connection_logs")
        .select("id, event_type, status, message, created_at")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    const connected = Boolean(config?.is_enabled && config.status === "connected");
    const result: WhatsAppStatus = {
      serverConfigured: hasWhatsAppServerCredentials(),
      connected,
      phoneNumberId: config?.endpoint_url || null,
      phoneDisplay: config?.model_name || null,
      status: config?.status ?? connection?.status ?? null,
      lastError: connection?.last_error ?? null,
      connectedAt: connection?.connected_at ?? null,
      logs: logs ?? [],
    };
    return result;
  });

export const connectWhatsAppFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { phoneNumberId: string }) => {
    const id = input?.phoneNumberId?.trim() ?? "";
    if (!/^\d{6,}$/.test(id)) {
      throw new Error("Informe o Phone Number ID numérico do WhatsApp Manager.");
    }
    return { phoneNumberId: id };
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getWhatsAppCredentials } = await import("@/modules/whatsapp/cloud-api");
    const creds = getWhatsAppCredentials();
    if (!creds) {
      throw new Error("WHATSAPP_ACCESS_TOKEN não está configurado no servidor.");
    }
    const phone = await fetchVerifiedPhoneNumber(creds, data.phoneNumberId);

    const configPayload = {
      endpoint_url: phone.id,
      model_name: phone.display_phone_number || phone.verified_name || "Número verificado",
      is_enabled: true,
      status: "connected",
    };
    // A tabela não possui UNIQUE(user_id, service_key): consultamos e fazemos
    // UPDATE/INSERT explícito para não depender de constraint inexistente.
    const { data: existingConfig } = await supabaseAdmin
      .from("integration_configs")
      .select("id")
      .eq("user_id", context.userId)
      .eq("service_key", WHATSAPP_CONFIG_SERVICE_KEY)
      .maybeSingle();
    const configResult = existingConfig
      ? await supabaseAdmin
          .from("integration_configs")
          .update(configPayload)
          .eq("id", existingConfig.id)
      : await supabaseAdmin.from("integration_configs").insert({
          ...configPayload,
          user_id: context.userId,
          service_key: WHATSAPP_CONFIG_SERVICE_KEY,
          display_name: "WhatsApp Business Cloud API",
          secret_env_name: "WHATSAPP_ACCESS_TOKEN",
        });
    if (configResult.error)
      throw new Error(`Falha ao salvar conexão: ${configResult.error.message}`);

    const { error: connectionError } = await supabaseAdmin.from("whatsapp_connections").upsert(
      {
        user_id: context.userId,
        status: "connected",
        connected_phone: phone.display_phone_number || phone.id,
        last_error: null,
        connected_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (connectionError) throw new Error(`Falha ao salvar status: ${connectionError.message}`);

    await supabaseAdmin.from("whatsapp_connection_logs").insert({
      user_id: context.userId,
      event_type: "connected",
      status: "success",
      message: `Número ${phone.display_phone_number || phone.id} validado via Graph API.`,
    });
    return { connected: true, phoneNumberId: phone.id, phoneDisplay: phone.display_phone_number };
  });

export const disconnectWhatsAppFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("integration_configs")
      .update({ is_enabled: false, status: "disconnected" })
      .eq("user_id", context.userId)
      .eq("service_key", WHATSAPP_CONFIG_SERVICE_KEY);
    await supabaseAdmin
      .from("whatsapp_connections")
      .update({ status: "disconnected", last_error: "Desconectado pelo lojista." })
      .eq("user_id", context.userId);
    await supabaseAdmin.from("whatsapp_connection_logs").insert({
      user_id: context.userId,
      event_type: "disconnected",
      status: "success",
      message: "Conexão WhatsApp desativada pelo lojista.",
    });
    return { connected: false };
  });
