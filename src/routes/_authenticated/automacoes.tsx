import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Clock, Loader2, Play, Save } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { AUTOMATION_BLUEPRINTS } from "@/modules/automations/defaults";
import { runFollowUpsFn } from "@/modules/automations/followup.functions";

export const Route = createFileRoute("/_authenticated/automacoes")({
  head: () => ({
    meta: [
      { title: "Automações — Meell IA" },
      { name: "description", content: "Central de automações de atendimento e vendas." },
      { property: "og:title", content: "Automações — Meell IA" },
      { property: "og:description", content: "Central de automações de atendimento e vendas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AutomacoesPage,
});

interface EditableAutomation {
  id?: string;
  automation_type: string;
  name: string;
  description: string;
  is_enabled: boolean;
  trigger_delay_minutes: number;
  message_template: string;
  requires_integration: string | null;
}

function AutomacoesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const runFollowUps = useServerFn(runFollowUpsFn);
  const [editing, setEditing] = useState<EditableAutomation | null>(null);
  const [running, setRunning] = useState(false);

  const { data: savedRows = [] } = useQuery({
    queryKey: ["automations", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("automations")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const mergedList: EditableAutomation[] = AUTOMATION_BLUEPRINTS.map((bp) => {
    const existing = savedRows.find((r) => r.automation_type === bp.automation_type);
    if (existing) {
      return {
        id: existing.id,
        automation_type: existing.automation_type,
        name: existing.name,
        description: existing.description,
        is_enabled: existing.is_enabled,
        trigger_delay_minutes: existing.trigger_delay_minutes,
        message_template: existing.message_template,
        requires_integration: existing.requires_integration,
      };
    }
    return {
      automation_type: bp.automation_type,
      name: bp.name,
      description: bp.description,
      is_enabled: false,
      trigger_delay_minutes: bp.defaultDelayMinutes,
      message_template: bp.defaultTemplate,
      requires_integration: bp.requiresIntegration,
    };
  });

  const saveMutation = useMutation({
    mutationFn: async (item: EditableAutomation) => {
      if (item.trigger_delay_minutes < 0 || !Number.isFinite(item.trigger_delay_minutes)) {
        throw new Error("O tempo de espera não pode ser negativo.");
      }
      if (item.id) {
        const { error } = await supabase
          .from("automations")
          .update({
            is_enabled: item.is_enabled,
            trigger_delay_minutes: item.trigger_delay_minutes,
            message_template: item.message_template,
          })
          .eq("id", item.id)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("automations").insert({
          user_id: user.id,
          automation_type: item.automation_type,
          name: item.name,
          description: item.description,
          is_enabled: item.is_enabled,
          trigger_delay_minutes: item.trigger_delay_minutes,
          message_template: item.message_template,
          requires_integration: item.requires_integration,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["automations", user.id] });
      setEditing(null);
      toast.success("Regra de automação atualizada!");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar automação."),
  });

  async function executeFollowUps() {
    setRunning(true);
    try {
      const result = await runFollowUps({ data: undefined });
      if (result.errors.length > 0) {
        toast.warning(
          `${result.sent} follow-up(s) enviado(s), ${result.errors.length} falha(s). Verifique os eventos do WhatsApp.`,
        );
      } else {
        toast.success(
          `${result.sent} follow-up(s) enviado(s) de ${result.evaluated} regra(s)/conversa(s) avaliada(s).`,
        );
      }
      queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao executar follow-ups.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
            Central de Automações
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure fluxos automáticos respeitando as políticas e permissões das integrações
            ativas.
          </p>
        </div>
        <Button variant="brand" disabled={running} onClick={() => void executeFollowUps()}>
          {running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
          Executar follow-ups
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Follow-ups só disparam uma vez por nova mensagem e não enviam pelo WhatsApp fora da janela
        de 24h da Meta. Para execução automática, configure o endpoint /api/public/followups/run com
        CRON_SECRET.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        {mergedList.map((item) => {
          const isOpen = editing?.automation_type === item.automation_type;
          const draft = isOpen ? editing : item;

          return (
            <div
              key={item.automation_type}
              className="meell-card flex flex-col justify-between p-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-foreground">
                      {item.name}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                  <Switch
                    checked={item.is_enabled}
                    onCheckedChange={(checked) =>
                      saveMutation.mutate({ ...item, is_enabled: checked })
                    }
                    aria-label={`Ativar ou desativar ${item.name}`}
                  />
                </div>

                {item.requires_integration && (
                  <div className="flex items-start gap-2 rounded-lg bg-secondary/70 px-3 py-2 text-[11px] text-muted-foreground">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <span>Requer: {item.requires_integration}</span>
                  </div>
                )}

                {isOpen && draft ? (
                  <div className="space-y-3 border-t pt-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Tempo de espera (minutos)</Label>
                      <Input
                        type="number"
                        min={0}
                        value={draft.trigger_delay_minutes}
                        onChange={(e) =>
                          setEditing({
                            ...draft,
                            trigger_delay_minutes: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Mensagem / diretriz configurada</Label>
                      <Textarea
                        rows={3}
                        value={draft.message_template}
                        onChange={(e) => setEditing({ ...draft, message_template: e.target.value })}
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="brand"
                        disabled={saveMutation.isPending}
                        onClick={() => saveMutation.mutate(draft)}
                      >
                        {saveMutation.isPending ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Save className="size-3.5" />
                        )}
                        Salvar regra
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between border-t pt-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="size-3.5" />
                      <span>
                        {item.trigger_delay_minutes === 0
                          ? "Disparo imediato"
                          : `Aguardar ${item.trigger_delay_minutes} min`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={item.is_enabled ? "default" : "secondary"}>
                        {item.is_enabled ? "Ativa" : "Inativa"}
                      </Badge>
                      <Button size="sm" variant="outline" onClick={() => setEditing(item)}>
                        Configurar
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
