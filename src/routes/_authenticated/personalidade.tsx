import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/personalidade")({
  head: () => ({
    meta: [
      { title: "Personalidade da Meell — Meell IA" },
      { name: "description", content: "Configure o tom de voz, estilo e regras da Meell IA." },
      { property: "og:title", content: "Personalidade da Meell — Meell IA" },
      {
        property: "og:description",
        content: "Configure o tom de voz, estilo e regras da Meell IA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PersonalidadePage,
});

function PersonalidadePage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const { data: personality, isLoading } = useQuery({
    queryKey: ["personality", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ai_personalities")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [form, setForm] = useState({
    assistant_name: "Meell IA",
    tone_of_voice: "acolhedor_consultivo",
    formality_level: "equilibrado",
    communication_style: "humanizado_persuasivo",
    emoji_usage: "moderado",
    response_length: "medio",
    initial_greeting:
      "Olá! 💜 Eu sou a Meell IA, assistente inteligente de vendas. Como posso ajudar você hoje?",
    product_presentation_style:
      "Apresentar benefícios práticos conectados à necessidade real da cliente e conduzir até o checkout.",
    objection_handling_style:
      "Acolher dúvidas com empatia, responder com base nos dados cadastrados e nunca pressionar.",
    prohibited_behaviors:
      "Nunca inventar preços, condições ou garantias. Nunca criar falsa urgência. Nunca afirmar que é uma pessoa humana.",
    custom_instructions: "",
  });

  useEffect(() => {
    if (!personality) return;
    setForm({
      assistant_name: personality.assistant_name,
      tone_of_voice: personality.tone_of_voice,
      formality_level: personality.formality_level,
      communication_style: personality.communication_style,
      emoji_usage: personality.emoji_usage,
      response_length: personality.response_length,
      initial_greeting: personality.initial_greeting,
      product_presentation_style: personality.product_presentation_style,
      objection_handling_style: personality.objection_handling_style,
      prohibited_behaviors: personality.prohibited_behaviors,
      custom_instructions: personality.custom_instructions,
    });
  }, [personality]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.assistant_name.trim()) {
        throw new Error("Informe o nome da assistente.");
      }
      const { error } = await supabase
        .from("ai_personalities")
        .upsert({ user_id: user.id, ...form }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["personality", user.id] });
      queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      toast.success("Personalidade da Meell IA salva com sucesso!");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar."),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
            Personalidade da Meell
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Defina como a IA conversa, apresenta produtos, quebra objeções e segue regras da sua
            marca.
          </p>
        </div>
        <Button
          variant="brand"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending || isLoading}
        >
          {saveMutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          Salvar Personalidade
        </Button>
      </div>

      <div className="meell-card space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="assistant-name">Nome da assistente</Label>
            <Input
              id="assistant-name"
              value={form.assistant_name}
              onChange={(e) => setForm((f) => ({ ...f, assistant_name: e.target.value }))}
              placeholder="Meell IA"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Tom de voz</Label>
            <Select
              value={form.tone_of_voice}
              onValueChange={(v) => setForm((f) => ({ ...f, tone_of_voice: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="acolhedor_consultivo">Acolhedor e consultivo</SelectItem>
                <SelectItem value="elegante_sofisticado">Elegante e sofisticado</SelectItem>
                <SelectItem value="energetico_vendedor">Energético e persuasivo</SelectItem>
                <SelectItem value="direto_objetivo">Direto e objetivo</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Nível de formalidade</Label>
            <Select
              value={form.formality_level}
              onValueChange={(v) => setForm((f) => ({ ...f, formality_level: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="informal_proximo">Informal e próximo</SelectItem>
                <SelectItem value="equilibrado">Equilibrado (natural e profissional)</SelectItem>
                <SelectItem value="formal_corporativo">Formal e corporativo</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Estilo de comunicação</Label>
            <Select
              value={form.communication_style}
              onValueChange={(v) => setForm((f) => ({ ...f, communication_style: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="humanizado_persuasivo">Humanizado e persuasivo</SelectItem>
                <SelectItem value="didatico_explicativo">Didático e explicativo</SelectItem>
                <SelectItem value="consultivo_estrategico">Consultivo estratégico</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Uso de emojis</Label>
            <Select
              value={form.emoji_usage}
              onValueChange={(v) => setForm((f) => ({ ...f, emoji_usage: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nenhum">Nenhum emoji</SelectItem>
                <SelectItem value="sutil">Sutil (apenas pontual)</SelectItem>
                <SelectItem value="moderado">Moderado e amigável</SelectItem>
                <SelectItem value="expressivo">Expressivo</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Tamanho médio das respostas</Label>
            <Select
              value={form.response_length}
              onValueChange={(v) => setForm((f) => ({ ...f, response_length: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="curto">Curto (estilo WhatsApp rápido)</SelectItem>
                <SelectItem value="medio">Médio (equilibrado e claro)</SelectItem>
                <SelectItem value="detalhado">Detalhado (explicação completa)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="initial-greeting">Saudação inicial</Label>
          <Textarea
            id="initial-greeting"
            rows={2}
            value={form.initial_greeting}
            onChange={(e) => setForm((f) => ({ ...f, initial_greeting: e.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="product-style">Forma de apresentar produtos</Label>
          <Textarea
            id="product-style"
            rows={3}
            value={form.product_presentation_style}
            onChange={(e) => setForm((f) => ({ ...f, product_presentation_style: e.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="objection-style">Forma de lidar com objeções</Label>
          <Textarea
            id="objection-style"
            rows={3}
            value={form.objection_handling_style}
            onChange={(e) => setForm((f) => ({ ...f, objection_handling_style: e.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prohibited">Comportamentos proibidos</Label>
          <Textarea
            id="prohibited"
            rows={3}
            value={form.prohibited_behaviors}
            onChange={(e) => setForm((f) => ({ ...f, prohibited_behaviors: e.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="custom-instructions">Instruções personalizadas (regras próprias)</Label>
          <Textarea
            id="custom-instructions"
            rows={4}
            placeholder="Escreva regras específicas do seu negócio, frases da marca, condições especiais de atendimento ou orientações para a Meell IA..."
            value={form.custom_instructions}
            onChange={(e) => setForm((f) => ({ ...f, custom_instructions: e.target.value }))}
          />
        </div>
      </div>
    </div>
  );
}
