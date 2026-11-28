/** Executor real de follow-ups. Somente servidor. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  renderFollowUpTemplate,
  shouldRunFollowUp,
  withLastRun,
  type FollowUpCandidate,
  type FollowUpRule,
} from "./followups";

type DbClient = SupabaseClient<Database>;

export interface FollowUpRunResult {
  userId: string;
  evaluated: number;
  sent: number;
  skipped: number;
  errors: string[];
}

export async function runDueFollowUpsForUser(
  supabase: DbClient,
  userId: string,
  now: Date = new Date(),
): Promise<FollowUpRunResult> {
  const result: FollowUpRunResult = { userId, evaluated: 0, sent: 0, skipped: 0, errors: [] };

  const [rulesRes, conversationsRes] = await Promise.all([
    supabase.from("automations").select("*").eq("user_id", userId).eq("is_enabled", true),
    supabase
      .from("conversations")
      .select(
        "id, user_id, last_message_at, status, channel, customer_name, customer_phone, ai_auto_enabled",
      )
      .eq("user_id", userId)
      .neq("status", "finalizada"),
  ]);

  if (rulesRes.error) throw new Error(rulesRes.error.message);
  if (conversationsRes.error) throw new Error(conversationsRes.error.message);

  const rules: FollowUpRule[] = (rulesRes.data ?? []).map((r) => ({
    id: r.id,
    automationType: r.automation_type,
    name: r.name,
    delayMinutes: r.trigger_delay_minutes,
    messageTemplate: r.message_template,
    isEnabled: r.is_enabled,
    config: r.config,
  }));
  const candidates: FollowUpCandidate[] = (conversationsRes.data ?? []).map((c) => ({
    conversationId: c.id,
    userId: c.user_id,
    lastMessageAt: c.last_message_at,
    status: c.status,
    channel: c.channel,
    customerName: c.customer_name,
    customerPhone: c.customer_phone,
    aiAutoEnabled: c.ai_auto_enabled,
  }));
  if (rules.length === 0) return result;

  for (const rule of rules) {
    for (const candidate of candidates) {
      result.evaluated += 1;
      if (!shouldRunFollowUp(rule, candidate, now)) {
        result.skipped += 1;
        continue;
      }
      const content = renderFollowUpTemplate(rule.messageTemplate, candidate.customerName);
      if (!content) {
        result.skipped += 1;
        continue;
      }

      const { error: insertError } = await supabase.from("messages").insert({
        conversation_id: candidate.conversationId,
        user_id: userId,
        sender_type: "ai",
        content,
        media_type: "text",
        delivery_status: "delivered",
      });
      if (insertError) {
        result.errors.push(insertError.message);
        result.skipped += 1;
        continue;
      }

      await supabase
        .from("conversations")
        .update({
          last_message_preview: content.slice(0, 140),
          last_message_at: now.toISOString(),
          unread_count: 0,
        })
        .eq("id", candidate.conversationId)
        .eq("user_id", userId);

      await supabase
        .from("automations")
        .update({ config: withLastRun(rule.config, candidate.conversationId, now.toISOString()) })
        .eq("id", rule.id)
        .eq("user_id", userId);
      result.sent += 1;
    }
  }
  return result;
}
