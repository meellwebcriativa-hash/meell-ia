import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, Copy, ExternalLink, Link2, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createPublicChatLinkFn,
  getPublicChatLinkFn,
  revokePublicChatLinkFn,
} from "@/modules/public-chat/link.functions";

export const Route = createFileRoute("/_authenticated/link-do-chat")({
  head: () => ({
    meta: [
      { title: "Link do chat para anúncios — Meell IA" },
      {
        name: "description",
        content: "Link público da Meell IA para divulgar nos anúncios e redes sociais.",
      },
    ],
  }),
  component: PublicChatLinkPage,
});

const STORAGE_KEY = "meell_public_chat_url";

function savedUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function PublicChatLinkPage() {
  const queryClient = useQueryClient();
  const getLink = useServerFn(getPublicChatLinkFn);
  const createLink = useServerFn(createPublicChatLinkFn);
  const revokeLink = useServerFn(revokePublicChatLinkFn);

  const [chatUrl, setChatUrl] = useState(savedUrl);
  const [form, setForm] = useState({
    label: "Anúncios",
    campaignName: "",
    adName: "",
    flowName: "",
  });

  const linkQuery = useQuery({
    queryKey: ["public-chat-link"],
    queryFn: () => getLink(),
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: () => createLink({ data: form }),
    onSuccess: (result) => {
      setChatUrl(result.url);
      try {
        window.localStorage.setItem(STORAGE_KEY, result.url);
      } catch {
        // Sem localStorage o link continua disponível nesta sessão.
      }
      void queryClient.invalidateQueries({ queryKey: ["public-chat-link"] });
      toast.success("Link pronto! Copie e cole nos seus anúncios.");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Não foi possível criar o link."),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => revokeLink({ data: { id } }),
    onSuccess: () => {
      setChatUrl("");
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Sem localStorage nada a limpar.
      }
      void queryClient.invalidateQueries({ queryKey: ["public-chat-link"] });
      toast.success("Link revogado. O link antigo não abre mais o chat.");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Não foi possível revogar o link."),
  });

  const errorMessage = linkQuery.error instanceof Error ? linkQuery.error.message : "";
  const needsSql = /public_chat_links|does not exist|42P01/i.test(errorMessage) && !linkQuery.data;
  const activeLink = linkQuery.data;

  async function copyUrl() {
    if (!chatUrl) return;
    try {
      await navigator.clipboard.writeText(chatUrl);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto manualmente.");
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Link do chat para anúncios
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Use este link na Meta e nas redes sociais. Cada clique abre uma conversa nova com a
            Meell IA, que aparece na Central de Atendimento.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/atendimento">
            Ver conversas
            <ArrowUpRight className="size-4" />
          </Link>
        </Button>
      </div>

      {needsSql ? (
        <div className="meell-card border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-semibold">Ative o chat público no Supabase</p>
          <p className="mt-1 text-xs">
            Aplique o arquivo <code>docs/public-chat-schema.sql</code> no SQL Editor do projeto
            Meell IA e recarregue esta página. Nenhuma tabela é criada automaticamente.
          </p>
        </div>
      ) : (
        <>
          <section className="meell-card space-y-4 p-5">
            <div className="flex items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-lilac text-primary">
                <Link2 className="size-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-foreground">
                  Seu link de divulgação
                </h2>
                <p className="text-xs text-muted-foreground">
                  Cole este endereço como destino do seu anúncio ou na bio do perfil.
                </p>
              </div>
            </div>

            {linkQuery.isLoading ? (
              <div className="h-10 animate-pulse rounded-lg bg-secondary/60" />
            ) : activeLink ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="secondary">Ativo</Badge>
                <span className="font-semibold">{activeLink.label}</span>
                <span className="text-muted-foreground">
                  {activeLink.uses_count} conversa(s) iniciada(s)
                  {activeLink.campaign_name ? ` · ${activeLink.campaign_name}` : ""}
                </span>
              </div>
            ) : (
              !linkQuery.isFetching && (
                <p className="rounded-xl bg-secondary/40 p-3 text-xs text-muted-foreground">
                  Nenhum link ativo. Crie o primeiro link para começar a divulgar.
                </p>
              )
            )}

            {chatUrl && (
              <div className="space-y-1.5">
                <Label htmlFor="chat-url">Link público</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="chat-url"
                    readOnly
                    value={chatUrl}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <Button variant="brand" className="shrink-0" onClick={() => void copyUrl()}>
                    <Copy className="size-4" /> Copiar link
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Guarde este link: ao gerar outro, o anterior deixa de funcionar.
                </p>
              </div>
            )}
          </section>

          <section className="meell-card space-y-4 p-5">
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                {activeLink ? "Trocar link (campanha nova)" : "Criar link"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Os campos abaixo são apenas para identificar de onde veio cada conversa.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="chat-label">Rótulo</Label>
                <Input
                  id="chat-label"
                  value={form.label}
                  onChange={(event) => setForm({ ...form, label: event.target.value })}
                  placeholder="Anúncios"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chat-campaign">Campanha (opcional)</Label>
                <Input
                  id="chat-campaign"
                  value={form.campaignName}
                  onChange={(event) => setForm({ ...form, campaignName: event.target.value })}
                  placeholder="Ex.: Meta — conversão"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chat-ad">Anúncio (opcional)</Label>
                <Input
                  id="chat-ad"
                  value={form.adName}
                  onChange={(event) => setForm({ ...form, adName: event.target.value })}
                  placeholder="Ex.: criativo vídeo 01"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chat-flow">Origem/fluxo (opcional)</Label>
                <Input
                  id="chat-flow"
                  value={form.flowName}
                  onChange={(event) => setForm({ ...form, flowName: event.target.value })}
                  placeholder="Ex.: link da bio"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="brand"
                disabled={createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                {activeLink ? "Gerar novo link" : "Gerar link"}
              </Button>
              {activeLink && (
                <Button
                  variant="ghost"
                  disabled={revokeMutation.isPending}
                  onClick={() => revokeMutation.mutate(activeLink.id)}
                >
                  {revokeMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Trash2 className="size-4" />
                  )}
                  Revogar link
                </Button>
              )}
            </div>
          </section>

          <section className="meell-card space-y-3 p-5 text-sm">
            <h2 className="font-display text-base font-bold text-foreground">Como usar</h2>
            <ol className="list-inside list-decimal space-y-2 text-xs text-muted-foreground">
              <li>Gere o link acima e copie o endereço completo.</li>
              <li>Cole como destino do anúncio no Meta (ou na bio do perfil).</li>
              <li>
                A cliente conversa com a Meell IA no navegador; acompanhe em{" "}
                <Link
                  className="inline-flex items-center gap-1 font-semibold text-primary"
                  to="/atendimento"
                >
                  Central de Atendimento <ExternalLink className="size-3" />
                </Link>
                .
              </li>
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
