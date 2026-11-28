import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { runDueFollowUpsForUser } from "./followups.runner.server";

/** Executa manualmente os follow-ups vencidos da loja autenticada. */
export const runFollowUpsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return runDueFollowUpsForUser(context.supabase, context.userId);
  });
