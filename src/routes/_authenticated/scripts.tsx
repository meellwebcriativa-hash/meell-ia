import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, Eye, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { FUNNEL_STAGE_LABELS, type ScriptStep } from "@/modules/ai/types";
import { createSevenStageSalesSteps } from "@/modules/scripts/templates";

export const Route = createFileRoute("/_authenticated/scripts")({
  head: () => ({
    meta: [
      { title: "Scripts de Atendimento — Meell IA" },
      { name: "description", content: "Roteiros sequenciais de vendas conduzidos pela Meell IA." },
    ],
  }),
  component: ScriptsPage,
});

const STAGES = [
  "recepcao",
  "identificacao",
  "apresentacao",
  "beneficios",
  "duvidas",
  "fechamento",
  "checkout",
] as const;
const MEDIA_TYPES = ["none", "image", "video", "audio", "document", "link"] as const;

interface ScriptDraft {
  id?: string;
  name: string;
  description: string;
  product_id: string | null;
  is_active: boolean;
  steps: ScriptStep[];
}

function normalizeSteps(steps: ScriptStep[]): ScriptStep[] {
  return steps.map((step, index) => ({ ...step, order: index }));
}

function ScriptsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ScriptDraft | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const { data: scripts = [], isLoading } = useQuery({
    queryKey: ["scripts", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales_scripts")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: products = [] } = useQuery({
    queryKey: ["products", user.id],
    queryFn: async () => {
      const { data } = await supabase.from("products").select("id, name").eq("user_id", user.id);
      return data ?? [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (item: ScriptDraft) => {
      if (!item.name.trim() || item.steps.length === 0) {
        throw new Error("Informe o nome e ao menos uma etapa.");
      }
      const payload = {
        user_id: user.id,
        name: item.name.trim(),
        description: item.description.trim(),
        product_id: item.product_id,
        is_active: item.is_active,
        steps: normalizeSteps(item.steps) as unknown as never,
      };
      if (item.is_active) {
        await supabase.from("sales_scripts").update({ is_active: false }).eq("user_id", user.id);
      }
      const res = item.id
        ? await supabase
            .from("sales_scripts")
            .update(payload)
            .eq("id", item.id)
            .eq("user_id", user.id)
        : await supabase.from("sales_scripts").insert(payload);
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scripts", user.id] });
      setDraft(null);
      toast.success("Script salvo com sucesso.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar script."),
  });

  function updateStep(index: number, patch: Partial<ScriptStep>) {
    if (!draft) return;
    const steps = [...draft.steps];
    const current = steps[index];
    if (!current) return;
    steps[index] = { ...current, ...patch } as ScriptStep;
    setDraft({ ...draft, steps });
  }

  function moveStep(index: number, direction: -1 | 1) {
    if (!draft) return;
    const target = index + direction;
    if (target < 0 || target >= draft.steps.length) return;
    const steps = [...draft.steps];
    const current = steps[index];
    const targetStep = steps[target];
    if (!current || !targetStep) return;
    steps[index] = targetStep;
    steps[target] = current;
    setDraft({ ...draft, steps: normalizeSteps(steps) });
  }

  const preview = scripts.find((s) => s.id === previewId);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Scripts de Atendimento</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            A Meell IA segue as etapas na ordem, adaptando-se às perguntas da cliente sem reiniciar
            o roteiro.
          </p>
        </div>
        <Button
          variant="brand"
          onClick={() =>
            setDraft({
              name: "",
              description: "",
              product_id: null,
              is_active: false,
              steps: createSevenStageSalesSteps(),
            })
          }
        >
          <Plus className="size-4" /> Novo script (7 etapas)
        </Button>
      </div>

      {isLoading ? (
        <div className="meell-card h-40 animate-pulse" />
      ) : scripts.length === 0 ? (
        <div className="meell-card p-10 text-center">
          <p className="font-display font-semibold">Nenhum script criado</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Crie um roteiro de 7 etapas para guiar a Meell IA da recepção ao checkout.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {scripts.map((script) => {
            const steps = Array.isArray(script.steps)
              ? (script.steps as unknown as ScriptStep[])
              : [];
            return (
              <div key={script.id} className="meell-card space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold">{script.name}</h2>
                    <p className="mt-1 text-xs text-muted-foreground">{script.description}</p>
                  </div>
                  <Badge variant={script.is_active ? "default" : "secondary"}>
                    {script.is_active ? "Ativo" : "Inativo"}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {normalizeSteps(steps).map((step) => (
                    <Badge key={step.id} variant="outline" className="text-[10px]">
                      {FUNNEL_STAGE_LABELS[step.stage_type] ?? step.stage_type}
                    </Badge>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setDraft({
                        id: script.id,
                        name: script.name,
                        description: script.description,
                        product_id: script.product_id,
                        is_active: script.is_active,
                        steps: normalizeSteps(steps),
                      })
                    }
                  >
                    <Pencil className="size-3.5" /> Editar etapas
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPreviewId(script.id)}>
                    <Eye className="size-3.5" /> Prévia
                  </Button>
                  {!script.is_active && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        saveMutation.mutate({
                          id: script.id,
                          name: script.name,
                          description: script.description,
                          product_id: script.product_id,
                          is_active: true,
                          steps,
                        })
                      }
                    >
                      Ativar
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto text-destructive"
                    onClick={async () => {
                      const { error } = await supabase
                        .from("sales_scripts")
                        .delete()
                        .eq("id", script.id)
                        .eq("user_id", user.id);
                      if (error) toast.error(error.message);
                      else {
                        queryClient.invalidateQueries({ queryKey: ["scripts", user.id] });
                        toast.success("Script excluído.");
                      }
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Editar script" : "Novo script"}</DialogTitle>
            <DialogDescription>
              Reordene, duplique e ajuste as mensagens. Cada etapa pode anexar mídia e ter
              alternativas.
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Nome *</Label>
                  <Input
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Produto vinculado (opcional)</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    value={draft.product_id ?? ""}
                    onChange={(e) => setDraft({ ...draft, product_id: e.target.value || null })}
                  >
                    <option value="">Nenhum</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Descrição</Label>
                <Input
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Etapas do roteiro</Label>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        steps: normalizeSteps([
                          ...draft.steps,
                          {
                            id: crypto.randomUUID(),
                            order: draft.steps.length,
                            stage_type: "duvidas",
                            title: `Etapa ${draft.steps.length + 1}`,
                            message: "",
                            condition: "",
                            delay_seconds: 2,
                            media_type: "none",
                            media_url: "",
                            media_name: "",
                            alternative_messages: [],
                          },
                        ]),
                      })
                    }
                  >
                    <Plus className="size-3.5" /> Etapa
                  </Button>
                </div>
                {draft.steps.map((step, index) => (
                  <div key={step.id} className="space-y-2 rounded-xl border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{index + 1}</Badge>
                      <Input
                        className="h-8 max-w-[200px]"
                        value={step.title}
                        onChange={(e) => updateStep(index, { title: e.target.value })}
                      />
                      <select
                        className="h-8 rounded-md border border-input bg-transparent px-2 text-xs"
                        value={step.stage_type}
                        onChange={(e) =>
                          updateStep(index, {
                            stage_type: e.target.value as ScriptStep["stage_type"],
                          })
                        }
                      >
                        {STAGES.map((stage) => (
                          <option key={stage} value={stage}>
                            {FUNNEL_STAGE_LABELS[stage]}
                          </option>
                        ))}
                      </select>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        onClick={() => moveStep(index, -1)}
                        aria-label="Mover para cima"
                      >
                        <ArrowUp className="size-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        onClick={() => moveStep(index, 1)}
                        aria-label="Mover para baixo"
                      >
                        <ArrowDown className="size-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        aria-label="Duplicar etapa"
                        onClick={() => {
                          const steps = [...draft.steps];
                          steps.splice(index + 1, 0, { ...step, id: crypto.randomUUID() });
                          setDraft({ ...draft, steps: normalizeSteps(steps) });
                        }}
                      >
                        <Copy className="size-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7 text-destructive"
                        aria-label="Remover etapa"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            steps: normalizeSteps(draft.steps.filter((_, i) => i !== index)),
                          })
                        }
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                    <Textarea
                      rows={2}
                      placeholder="Mensagem base da etapa"
                      value={step.message}
                      onChange={(e) => updateStep(index, { message: e.target.value })}
                    />
                    <div className="grid gap-2 sm:grid-cols-3">
                      <Input
                        placeholder="Condição de disparo"
                        value={step.condition}
                        onChange={(e) => updateStep(index, { condition: e.target.value })}
                      />
                      <Input
                        type="number"
                        min={0}
                        placeholder="Atraso (s)"
                        value={step.delay_seconds}
                        onChange={(e) =>
                          updateStep(index, {
                            delay_seconds: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                      <select
                        className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
                        value={step.media_type}
                        onChange={(e) =>
                          updateStep(index, {
                            media_type: e.target.value as ScriptStep["media_type"],
                          })
                        }
                      >
                        {MEDIA_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type === "none" ? "Sem mídia" : type}
                          </option>
                        ))}
                      </select>
                    </div>
                    {step.media_type !== "none" && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          placeholder="URL da mídia (https://)"
                          value={step.media_url}
                          onChange={(e) => updateStep(index, { media_url: e.target.value })}
                        />
                        <Input
                          placeholder="Nome da mídia"
                          value={step.media_name}
                          onChange={(e) => updateStep(index, { media_name: e.target.value })}
                        />
                      </div>
                    )}
                    <Input
                      placeholder="Mensagens alternativas (separadas por |)"
                      value={step.alternative_messages.join(" | ")}
                      onChange={(e) =>
                        updateStep(index, {
                          alternative_messages: e.target.value
                            .split("|")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-xl border p-3">
                <Label>Usar como script ativo</Label>
                <Switch
                  checked={draft.is_active}
                  onCheckedChange={(v) => setDraft({ ...draft, is_active: v })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Cancelar
            </Button>
            <Button
              variant="brand"
              disabled={saveMutation.isPending}
              onClick={() => draft && saveMutation.mutate(draft)}
            >
              {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />} Salvar script
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={preview !== undefined} onOpenChange={(open) => !open && setPreviewId(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Prévia: {preview?.name}</DialogTitle>
            <DialogDescription>
              Sequência que a Meell IA seguirá, respeitando o contexto real da conversa.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {preview &&
              (Array.isArray(preview.steps) ? (preview.steps as unknown as ScriptStep[]) : [])
                .sort((a, b) => a.order - b.order)
                .map((step, index) => (
                  <div
                    key={step.id}
                    className="rounded-xl border-l-2 border-primary bg-secondary/40 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold">
                        {index + 1}. {step.title}
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {FUNNEL_STAGE_LABELS[step.stage_type] ?? step.stage_type}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm">{step.message || "Sem mensagem definida"}</p>
                    {step.media_type !== "none" && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Anexo: {step.media_name || step.media_type}{" "}
                        {step.media_url ? `— ${step.media_url}` : ""}
                      </p>
                    )}
                  </div>
                ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
