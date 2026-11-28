import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Check,
  Clock3,
  Copy,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { OFFICIAL_MASCOT_AVATAR_URL } from "@/lib/mascot";
import { parsePixCardPayload, pixStatusLabel } from "@/modules/pix/pix";
import { parsePixReceiptCard } from "@/modules/receipts/receipts";
import { isValidChatToken } from "@/modules/public-chat/validation";

const chatSearchSchema = z.object({
  nome: z.string().optional(),
  utm_campaign: z.string().optional(),
  utm_content: z.string().optional(),
  utm_term: z.string().optional(),
  utm_source: z.string().optional(),
  fbclid: z.string().optional(),
});

type PublicMessage = {
  id: string;
  sender_type: string;
  content: string;
  media_type: string;
  created_at: string;
};

type ChatStatus = "starting" | "ready" | "invalid" | "error";

export const Route = createFileRoute("/chat/$token")({
  validateSearch: (search: Record<string, unknown>) => chatSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Fale com a Meell IA" },
      {
        name: "description",
        content: "Converse agora com o assistente inteligente e tire suas dúvidas.",
      },
      { property: "og:title", content: "Fale com a Meell IA" },
      {
        property: "og:description",
        content: "Converse agora com o assistente inteligente e tire suas dúvidas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PublicChatPage,
});

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string };
    return body.message || "Não foi possível concluir. Tente novamente.";
  } catch {
    return "Não foi possível concluir. Tente novamente.";
  }
}

function PublicPixCard({ content }: { content: string }) {
  const payload = useMemo(() => parsePixCardPayload(content), [content]);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!payload?.copyPaste) return;
    QRCode.toDataURL(payload.copyPaste, { width: 260, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [payload?.copyPaste]);

  if (!payload) return <p className="whitespace-pre-wrap break-words text-sm">{content}</p>;

  async function copy() {
    if (!payload?.copyPaste) return;
    try {
      await navigator.clipboard.writeText(payload.copyPaste);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Não foi possível copiar. Selecione o código manualmente.");
    }
  }

  return (
    <div className="w-full max-w-[300px] rounded-2xl border border-brand-pink/30 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-primary">
          <ShieldCheck className="size-4" /> Pagamento via PIX
        </span>
        <Badge variant="secondary" className="text-[10px]">
          <Clock3 className="size-3" /> {pixStatusLabel(String(payload.status))}
        </Badge>
      </div>
      <p className="mt-2 text-sm font-semibold">{payload.productName}</p>
      <p className="mt-1 text-xl font-extrabold text-primary">
        {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
          Number(payload.amount) || 0,
        )}
      </p>
      {qr ? (
        <img src={qr} alt="QR Code PIX" className="mx-auto mt-3 size-[150px]" />
      ) : (
        <div className="mx-auto mt-3 size-[150px] animate-pulse rounded-lg bg-secondary" />
      )}
      <Button
        type="button"
        variant="brand"
        size="sm"
        className="mt-3 w-full"
        onClick={() => void copy()}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied ? "Copiado!" : "Copiar código PIX"}
      </Button>
      <p className="mt-2 break-all rounded-lg bg-secondary/70 p-2 text-[10px] text-muted-foreground">
        {payload.copyPaste}
      </p>
      <p className="mt-2 text-[10px] text-muted-foreground">
        Assim que realizar o pagamento, envie seu comprovante PIX aqui para confirmarmos sua compra
        e liberar seu acesso! 💜
      </p>
    </div>
  );
}

function PublicPixReceiptCard({ content }: { content: string }) {
  const payload = useMemo(() => parsePixReceiptCard(content), [content]);
  if (!payload) return <p className="whitespace-pre-wrap break-words text-sm">{content}</p>;
  return (
    <div className="min-w-[220px] space-y-1 text-left text-xs">
      <p className="font-semibold">Comprovante PIX · {payload.label}</p>
      <p className="whitespace-pre-wrap break-words text-muted-foreground">{payload.message}</p>
    </div>
  );
}

function PublicChatPage() {
  const { token } = Route.useParams();
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<ChatStatus>("starting");
  const [errorMessage, setErrorMessage] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [assistantName, setAssistantName] = useState("Meell IA");
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!isValidChatToken(token)) {
      setStatus("invalid");
      setErrorMessage("Este link de chat não é válido. Peça um novo link à empresa.");
      return;
    }
    let active = true;
    const controller = new AbortController();

    async function start() {
      try {
        const response = await fetch("/api/public/chat/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            token,
            name: search.nome ?? "",
            utm: {
              campaign: search.utm_campaign ?? "",
              ad: search.utm_content ?? search.utm_term ?? "",
              flow: search.utm_source ?? (search.fbclid ? "meta_ads" : ""),
            },
          }),
        });
        if (!response.ok) {
          const message = await readError(response);
          if (!active) return;
          setErrorMessage(message);
          setStatus(response.status === 400 || response.status === 403 ? "invalid" : "error");
          return;
        }
        const body = (await response.json()) as {
          businessName?: string;
          assistantName?: string;
        };
        if (!active) return;
        setBusinessName(body.businessName ?? "");
        setAssistantName(body.assistantName || "Meell IA");
        setStatus("ready");
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
        setErrorMessage("Não foi possível abrir o chat. Verifique sua conexão e tente de novo.");
        setStatus("error");
      }
    }
    void start();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    token,
    search.nome,
    search.utm_campaign,
    search.utm_content,
    search.utm_term,
    search.utm_source,
    search.fbclid,
  ]);

  const messagesQuery = useQuery({
    queryKey: ["public-chat-messages", token],
    enabled: status === "ready",
    refetchInterval: 5000,
    queryFn: async (): Promise<PublicMessage[]> => {
      const response = await fetch("/api/public/chat/message", { method: "GET" });
      if (!response.ok) throw new Error(await readError(response));
      const body = (await response.json()) as { messages: PublicMessage[] };
      return body.messages ?? [];
    },
  });

  const sendMutation = useMutation({
    mutationFn: async (text: string) => {
      const response = await fetch("/api/public/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "Não foi possível enviar.");
      return body;
    },
    onSuccess: () => {
      setDraft("");
      void queryClient.invalidateQueries({ queryKey: ["public-chat-messages", token] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Falha ao enviar."),
  });

  const receiptMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/public/chat/receipt", {
        method: "POST",
        body: form,
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "Não foi possível enviar o comprovante.");
      return body;
    },
    onSuccess: (body) => {
      toast.success(body.message ?? "Comprovante enviado.");
      void queryClient.invalidateQueries({ queryKey: ["public-chat-messages", token] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Falha ao enviar."),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messagesQuery.data?.length, sendMutation.isPending]);

  const messages = messagesQuery.data ?? [];

  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(circle_at_top_left,rgba(240,225,255,0.55),transparent_45%)]">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b bg-card/95 px-4 py-3 backdrop-blur">
        <img
          src={OFFICIAL_MASCOT_AVATAR_URL}
          alt="Meell IA"
          className="size-10 rounded-full border-2 border-brand-pink/40 object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-bold">{assistantName}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {businessName ? `${businessName} · ` : ""}
            {status === "ready" ? "Online agora" : "Atendimento inteligente"}
          </p>
        </div>
        <Badge variant="secondary" className="gap-1 text-[10px]">
          <MessageCircle className="size-3" /> Chat
        </Badge>
      </header>

      {status !== "ready" ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-brand-lilac">
            {status === "starting" ? (
              <Loader2 className="size-7 animate-spin text-primary" />
            ) : (
              <MessageCircle className="size-7 text-primary" />
            )}
          </div>
          <h1 className="font-display text-xl font-bold">
            {status === "starting" ? "Abrindo seu atendimento..." : "Não foi possível abrir o chat"}
          </h1>
          {errorMessage && <p className="max-w-sm text-sm text-muted-foreground">{errorMessage}</p>}
          {status === "error" && (
            <Button variant="brand" onClick={() => window.location.reload()}>
              Tentar novamente
            </Button>
          )}
        </main>
      ) : (
        <>
          <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 overflow-y-auto p-4">
            {messagesQuery.isError && (
              <p className="rounded-xl bg-amber-50 p-3 text-center text-xs text-amber-800">
                Não foi possível atualizar as mensagens. Tentando novamente...
              </p>
            )}
            {messages.length === 0 && !messagesQuery.isLoading && (
              <p className="mt-8 text-center text-sm text-muted-foreground">
                Envie sua primeira mensagem para começar 💜
              </p>
            )}
            {messages.map((message) => {
              const isCustomer = message.sender_type === "customer";
              return (
                <div
                  key={message.id}
                  className={`flex ${isCustomer ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] ${isCustomer ? "items-end" : "items-start"} flex flex-col gap-1`}
                  >
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                        isCustomer
                          ? "rounded-br-sm bg-primary text-primary-foreground"
                          : "rounded-bl-sm border bg-card"
                      }`}
                    >
                      {message.media_type === "pix" ? (
                        <PublicPixCard content={message.content} />
                      ) : message.media_type === "pix_receipt" ? (
                        <PublicPixReceiptCard content={message.content} />
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{message.content}</p>
                      )}
                    </div>
                    <span className="px-1 text-[10px] text-muted-foreground">
                      {formatTime(message.created_at)}
                    </span>
                  </div>
                </div>
              );
            })}
            {sendMutation.isPending && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" /> digitando...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </main>

          <form
            className="sticky bottom-0 border-t bg-card/95 p-3 backdrop-blur"
            onSubmit={(event) => {
              event.preventDefault();
              const text = draft.trim();
              if (!text || sendMutation.isPending) return;
              sendMutation.mutate(text);
            }}
          >
            <input
              ref={receiptInputRef}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) receiptMutation.mutate(file);
              }}
            />
            <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                title="Enviar comprovante PIX"
                aria-label="Enviar comprovante PIX"
                disabled={receiptMutation.isPending}
                onClick={() => receiptInputRef.current?.click()}
              >
                {receiptMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                <span className="hidden sm:inline">Comprovante</span>
              </Button>
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Escreva sua mensagem..."
                aria-label="Mensagem"
                maxLength={2000}
                autoComplete="off"
              />
              <Button
                type="submit"
                variant="brand"
                disabled={!draft.trim() || sendMutation.isPending}
              >
                {sendMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                <span className="hidden sm:inline">Enviar</span>
              </Button>
            </div>
            <p className="mx-auto mt-2 flex max-w-2xl items-center gap-1 text-[10px] text-muted-foreground">
              <ArrowLeft className="size-3" /> Suas mensagens são atendidas pela equipe e pela IA da
              loja.
            </p>
          </form>
        </>
      )}
    </div>
  );
}
