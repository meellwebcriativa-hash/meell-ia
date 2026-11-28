import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Convite real para a cliente definir sua própria senha.
 * Nunca gera, grava nem exibe senha em texto aberto.
 */
export const sendSecureInviteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { saleId: string }) => {
    if (!input?.saleId) throw new Error("saleId obrigatório.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: sale } = await context.supabase
      .from("sales")
      .select("id,user_id,registration_email,signup_url,registration_status")
      .eq("id", data.saleId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!sale) throw new Error("Venda não encontrada.");
    if (!sale.registration_email.trim())
      throw new Error("Cadastre o e-mail da cliente antes de convidar.");

    let redirectTo: string | undefined;
    if (sale.signup_url.trim()) {
      try {
        const parsed = new URL(sale.signup_url);
        if (parsed.protocol !== "https:") throw new Error();
        redirectTo = parsed.toString();
      } catch {
        throw new Error("A URL do produto deve ser HTTPS para enviar o convite.");
      }
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: invited, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      sale.registration_email.trim(),
      redirectTo ? { redirectTo } : undefined,
    );
    if (error) throw error;

    await context.supabase.from("access_invites").insert({
      user_id: context.userId,
      sale_id: sale.id,
      email: sale.registration_email.trim(),
      provider: "supabase_auth",
      reference: invited.user.id,
      status: "sent",
    });
    await context.supabase.from("payment_audit_logs").insert({
      user_id: context.userId,
      entity_type: "sale",
      entity_id: sale.id,
      action: "secure_invite_sent",
      actor: "admin",
      details: { email: sale.registration_email.trim() },
    });

    return { sent: true, email: sale.registration_email.trim() };
  });

export const markAccessSentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { saleId: string }) => {
    if (!input?.saleId) throw new Error("saleId obrigatório.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("sales")
      .update({ registration_status: "access_sent", access_sent_at: new Date().toISOString() })
      .eq("id", data.saleId)
      .eq("user_id", context.userId);
    if (error) throw error;
    return { updated: true };
  });
