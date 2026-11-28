import { createFileRoute } from "@tanstack/react-router";

/**
 * Endpoint de cron para follow-ups. Requer header `x-cron-secret` igual a CRON_SECRET.
 * Chamadas sem segredo não executam nenhuma automação.
 */
export const Route = createFileRoute("/api/public/followups/run")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const secret = process.env["CRON_SECRET"]?.trim();
        if (!secret || request.headers.get("x-cron-secret") !== secret) {
          return Response.json({ executed: false, message: "Não autorizado." }, { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { runDueFollowUpsForUser } =
          await import("@/modules/automations/followups.runner.server");
        const { data: automations, error } = await supabaseAdmin
          .from("automations")
          .select("user_id")
          .eq("is_enabled", true);
        if (error) {
          return Response.json({ executed: false, message: error.message }, { status: 500 });
        }
        const userIds = Array.from(new Set((automations ?? []).map((a) => a.user_id)));
        const results = [];
        for (const userId of userIds) {
          results.push(await runDueFollowUpsForUser(supabaseAdmin, userId));
        }
        return Response.json({ executed: true, users: results.length, results });
      },
    },
  },
});
