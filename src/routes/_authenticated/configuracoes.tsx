import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { getSignedMediaUrl, uploadUserMedia } from "@/lib/storage";
import { AI_PROVIDER_CATALOG } from "@/modules/ai/types";
import { resolveMascotUrl } from "@/lib/mascot";
import { SaleSoundTestButton } from "@/components/layout/SaleNotifier";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — Meell IA" },
      { name: "description", content: "Dados da loja, mascote, notificações e motor de IA." },
    ],
  }),
  component: SettingsPage,
});

interface ProfileForm {
  full_name: string;
  business_name: string;
  phone: string;
  ai_enabled: boolean;
  ai_provider: string;
  ai_model: string;
  notify_new_message: boolean;
  notify_sale_closed: boolean;
  notify_human_handoff: boolean;
  sale_sound_enabled: boolean;
  sale_sound_volume: number;
  working_hours_enabled: boolean;
  working_hours_start: string;
  working_hours_end: string;
  mascot_path: string | null;
}

function SettingsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [mascotUrl, setMascotUrl] = useState("");
  const [form, setForm] = useState<ProfileForm | null>(null);

  const { data: profile } = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!profile) return;
    setForm({
      full_name: profile.full_name,
      business_name: profile.business_name,
      phone: profile.phone,
      ai_enabled: profile.ai_enabled,
      ai_provider: profile.ai_provider,
      ai_model: profile.ai_model,
      notify_new_message: profile.notify_new_message,
      notify_sale_closed: profile.notify_sale_closed,
      notify_human_handoff: profile.notify_human_handoff,
      sale_sound_enabled: profile.sale_sound_enabled ?? true,
      sale_sound_volume: profile.sale_sound_volume ?? 70,
      working_hours_enabled: profile.working_hours_enabled,
      working_hours_start: profile.working_hours_start,
      working_hours_end: profile.working_hours_end,
      mascot_path: profile.mascot_path,
    });
    if (profile.mascot_path) {
      getSignedMediaUrl(profile.mascot_path).then(setMascotUrl);
    }
  }, [profile]);

  async function uploadMascot(file: File | undefined) {
    if (!file || !form) return;
    setUploading(true);
    try {
      const uploaded = await uploadUserMedia({ userId: user.id, folder: "mascot", file });
      setForm({ ...form, mascot_path: uploaded.path });
      setMascotUrl(uploaded.signedUrl);
      toast.success("Mascote enviada. Salve as configurações para aplicar.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao enviar mascote.");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (!form) return;
    if (!form.business_name.trim()) {
      toast.error("Informe o nome da loja.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ ...form })
        .eq("id", user.id);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", user.id] });
      toast.success("Configurações salvas.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Configurações Gerais</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Identidade da loja, mascote oficial, notificações e comportamento da IA.
          </p>
        </div>
        <Button variant="brand" disabled={!form || saving} onClick={() => void save()}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Salvar configurações
        </Button>
      </div>

      {!form ? (
        <div className="meell-card h-64 animate-pulse" />
      ) : (
        <>
          <div className="meell-card space-y-4 p-5">
            <h2 className="font-display font-bold">Dados da loja</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Seu nome</Label>
                <Input
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nome da loja</Label>
                <Input
                  value={form.business_name}
                  onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Telefone de contato</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 rounded-xl border p-3">
              <img
                src={resolveMascotUrl(mascotUrl, "avatar")}
                alt="Mascote Meell IA"
                className="size-16 rounded-2xl border-2 border-brand-pink/40 object-cover"
              />
              <div className="min-w-0 flex-1">
                <Label>Mascote oficial</Label>
                <p className="text-xs text-muted-foreground">
                  PNG/JPG até 25 MB. Sem imagem customizada, a mascote oficial é usada.
                </p>
              </div>
              <Input
                id="mascot-file"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void uploadMascot(e.target.files?.[0])}
              />
              <Button
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => document.getElementById("mascot-file")?.click()}
              >
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                Trocar mascote
              </Button>
            </div>
          </div>

          <div className="meell-card space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold">Motor de Inteligência Artificial</h2>
              <Link
                to="/personalidade"
                className="text-xs font-medium text-primary hover:underline"
              >
                Personalizar personalidade →
              </Link>
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3">
              <div>
                <Label>Meell IA ativa</Label>
                <p className="text-xs text-muted-foreground">
                  Pausa globalmente as respostas automáticas.
                </p>
              </div>
              <Switch
                checked={form.ai_enabled}
                onCheckedChange={(v) => setForm({ ...form, ai_enabled: v })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Provedor</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {AI_PROVIDER_CATALOG.map((provider) => {
                  const selected = form.ai_provider === provider.key;
                  const enabled = provider.status === "active";
                  return (
                    <button
                      key={provider.key}
                      type="button"
                      disabled={!enabled}
                      onClick={() =>
                        setForm({
                          ...form,
                          ai_provider: provider.key,
                          ai_model: provider.defaultModel,
                        })
                      }
                      className={`rounded-xl border p-3 text-left transition-colors ${selected ? "border-primary bg-brand-lilac/50" : "hover:bg-secondary/50"} ${!enabled ? "cursor-not-allowed opacity-60" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{provider.name}</span>
                        <Badge variant={enabled ? "default" : "secondary"}>
                          {enabled ? "Ativo" : "Requer chave"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{provider.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Modelo</Label>
              <Input
                value={form.ai_model}
                onChange={(e) => setForm({ ...form, ai_model: e.target.value })}
              />
            </div>
          </div>

          <div className="meell-card space-y-4 p-5">
            <h2 className="font-display font-bold">Notificações e expediente</h2>
            {(
              [
                ["notify_new_message", "Nova mensagem recebida"],
                ["notify_sale_closed", "Venda concluída"],
                ["notify_human_handoff", "Pedido de atendimento humano"],
                ["working_hours_enabled", "Respeitar horário de atendimento"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between rounded-xl border p-3">
                <Label>{label}</Label>
                <Switch
                  checked={form[key]}
                  onCheckedChange={(v) => setForm({ ...form, [key]: v })}
                />
              </div>
            ))}
            <div className="space-y-3 rounded-xl border p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label>Som de venda confirmada</Label>
                  <p className="text-xs text-muted-foreground">
                    Toca apenas quando uma venda for realmente confirmada.
                  </p>
                </div>
                <Switch
                  checked={form.sale_sound_enabled}
                  onCheckedChange={(v) => setForm({ ...form, sale_sound_enabled: v })}
                />
              </div>
              {form.sale_sound_enabled && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Volume</span>
                    <span>{form.sale_sound_volume}%</span>
                  </div>
                  <Slider
                    min={0}
                    max={100}
                    step={1}
                    value={[form.sale_sound_volume]}
                    onValueChange={([volume]) =>
                      setForm({ ...form, sale_sound_volume: volume ?? form.sale_sound_volume })
                    }
                    aria-label="Volume do som de venda"
                  />
                  <SaleSoundTestButton volume={form.sale_sound_volume} />
                </div>
              )}
            </div>
            {form.working_hours_enabled && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Início</Label>
                  <Input
                    type="time"
                    value={form.working_hours_start}
                    onChange={(e) => setForm({ ...form, working_hours_start: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Fim</Label>
                  <Input
                    type="time"
                    value={form.working_hours_end}
                    onChange={(e) => setForm({ ...form, working_hours_end: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
