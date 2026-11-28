import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, Loader2, PlugZap, ShieldCheck, Unplug } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  connectWhatsAppFn,
  disconnectWhatsAppFn,
  whatsappStatusFn,
} from "@/modules/whatsapp/integration.functions";

export const Route = createFileRoute("/_authenticated/whatsapp")({
  head: () => ({
    meta: [
      { title: "Conectar WhatsApp — Meell IA" },
      { name: "description", content: "Conexão real com a WhatsApp Business Cloud API." },
    ],
  }),
  component: WhatsAppPage,
});

function WhatsAppPage() {
  const queryClient = useQueryClient();
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const webhookUrl =
    typeof window === "undefined"
      ? "/api/public/whatsapp/webhook"
      : `${window.location.origin}/api/public/whatsapp/webhook`;
  const cronUrl =
    typeof window === "undefined"
      ? "/api/public/followups/run"
      : `${window.location.origin}/api/public/followups/run`;

  const { data: status, isLoading } = useQuery({
    queryKey: ["whatsapp-status"],
    queryFn: () => whatsappStatusFn(),
  });

  const connectMutation = useMutation({
    mutationFn: (id: string) => connectWhatsAppFn({ data: { phoneNumberId: id } }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp-status"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success(`Número ${res.phoneDisplay || res.phoneNumberId} validado e conectado.`);
      setPhoneNumberId("");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Falha na conexão."),
  });

  const disconnectMutation = useMutation({
    mutationFn: () => disconnectWhatsAppFn({ data: undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp-status"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("WhatsApp desconectado.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Falha ao desconectar."),
  });

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto manualmente.");
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">Conectar WhatsApp</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Integração real com a WhatsApp Business Cloud API da Meta. Nenhuma credencial fica no
          navegador ou no banco.
        </p>
      </div>

      <div className="meell-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div
            className={`flex size-12 items-center justify-center rounded-xl ${status?.connected ? "bg-status-online/15 text-status-online" : "bg-secondary text-muted-foreground"}`}
          >
            {status?.connected ? (
              <CheckCircle2 className="size-6" />
            ) : (
              <PlugZap className="size-6" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="font-display font-bold">
                {status?.connected ? "WhatsApp conectado" : "WhatsApp desconectado"}
              </p>
              <Badge variant={status?.connected ? "default" : "secondary"}>
                {status?.connected ? "Ativo" : "Aguardando configuração"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {status?.connected
                ? `Número: ${status.phoneDisplay || status.phoneNumberId} · validado via Graph API`
                : "Informe o Phone Number ID de um número já verificado no seu app Meta."}
            </p>
          </div>
        </div>
        {status?.connected && (
          <Button
            variant="outline"
            disabled={disconnectMutation.isPending}
            onClick={() => disconnectMutation.mutate()}
          >
            {disconnectMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Unplug className="size-4" />
            )}
            Desconectar
          </Button>
        )}
      </div>

      <Alert variant={status?.serverConfigured ? "default" : "destructive"}>
        <ShieldCheck className="size-4" />
        <AlertTitle>
          {status?.serverConfigured
            ? "Credenciais do servidor detectadas"
            : "Credenciais do servidor pendentes"}
        </AlertTitle>
        <AlertDescription>
          {status?.serverConfigured
            ? "WHATSAPP_ACCESS_TOKEN, WHATSAPP_APP_SECRET e WHATSAPP_VERIFY_TOKEN estão presentes no ambiente do servidor."
            : "Defina WHATSAPP_ACCESS_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN e (opcionalmente) WHATSAPP_API_VERSION como secrets do servidor. O app não aceita conexão simulada."}
        </AlertDescription>
      </Alert>

      <div className="meell-card space-y-4 p-5">
        <div>
          <h2 className="font-display text-base font-bold">1. Configure o webhook no Meta</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            No painel do seu app Meta → WhatsApp → Configuração, informe a URL abaixo e o mesmo
            valor de WHATSAPP_VERIFY_TOKEN. Assine os campos "messages".
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border bg-secondary/40 p-2">
          <code className="min-w-0 flex-1 truncate text-xs">{webhookUrl}</code>
          <Button size="sm" variant="outline" onClick={() => void copy(webhookUrl)}>
            <Copy className="size-3.5" /> Copiar
          </Button>
        </div>

        <div className="border-t pt-4">
          <h2 className="font-display text-base font-bold">2. Valide o número da loja</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            O Phone Number ID aparece em WhatsApp Manager → Números. A validação é feita com uma
            chamada real ao Graph API; se falhar, nada é salvo.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input
              inputMode="numeric"
              placeholder="Phone Number ID (somente números)"
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value.replace(/\D/g, ""))}
              disabled={!status?.serverConfigured}
            />
            <Button
              variant="brand"
              disabled={
                !status?.serverConfigured || connectMutation.isPending || !phoneNumberId.trim()
              }
              onClick={() => connectMutation.mutate(phoneNumberId.trim())}
            >
              {connectMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <PlugZap className="size-4" />
              )}
              Validar e conectar
            </Button>
          </div>
        </div>

        <div className="border-t pt-4">
          <h2 className="font-display text-base font-bold">3. Agende os follow-ups</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Configure um cron externo (ex.: a cada 15 minutos) com o header{" "}
            <code>x-cron-secret</code> igual a CRON_SECRET.
          </p>
          <div className="mt-3 flex items-center gap-2 rounded-xl border bg-secondary/40 p-2">
            <code className="min-w-0 flex-1 truncate text-xs">{cronUrl}</code>
            <Button size="sm" variant="outline" onClick={() => void copy(cronUrl)}>
              <Copy className="size-3.5" /> Copiar
            </Button>
          </div>
        </div>
      </div>

      <div className="meell-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold">Eventos recentes da conexão</h2>
          {isLoading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
        </div>
        {!status?.logs?.length ? (
          <p className="mt-3 text-xs text-muted-foreground">Nenhum evento registrado ainda.</p>
        ) : (
          <div className="mt-3 divide-y text-xs">
            {status.logs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{log.event_type}</span>
                <span className="text-muted-foreground">{log.message}</span>
                <Badge variant={log.status === "success" ? "default" : "secondary"}>
                  {log.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Mensagens fora da janela de 24 horas da Cloud API exigem template aprovado pela Meta; o
        envio é ignorado com registro em log em vez de simular a entrega.
      </p>
    </div>
  );
}
