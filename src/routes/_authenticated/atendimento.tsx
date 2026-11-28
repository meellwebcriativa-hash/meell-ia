import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bot,
  CircleStop,
  Copy,
  FileText,
  ImageIcon,
  Link2,
  Loader2,
  Mic,
  MoreHorizontal,
  Paperclip,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { formatTimeBR, getSignedMediaUrl, uploadUserMedia } from "@/lib/storage";
import { generateMeellReplyFn } from "@/modules/ai/engine.functions";
import { CONVERSATION_STATUS_LABELS, FUNNEL_STAGE_LABELS } from "@/modules/ai/types";
import { sendOperatorMessageFn } from "@/modules/messaging/send.functions";
import { createPixChargeFn } from "@/modules/pix/pix.functions";
import {
  createPublicChatLinkFn,
  getPublicChatLinkFn,
  revokePublicChatLinkFn,
} from "@/modules/public-chat/link.functions";
import { PixCard } from "@/components/pix/PixCard";
import { PixReceiptCard } from "@/components/receipts/PixReceiptCard";
import { useMascotContext } from "@/components/layout/MascotContext";

export const Route = createFileRoute("/_authenticated/atendimento")({
  head: () => ({
    meta: [
      { title: "Central de Atendimento — Meell IA" },
      {
        name: "description",
        content: "Atendimento estilo WhatsApp Web com IA, mídia e histórico real.",
      },
    ],
  }),
  component: InboxPage,
});

type Conversation = Tables<"conversations">;
type MessageRow = Tables<"messages"> & { signedUrl?: string | undefined };

type ComposerMode = "text" | "file" | "link" | "audio" | "pix";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function InboxPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { setActiveConversation } = useMascotContext();
  const channelId = useId().replace(/:/g, "");
  const generateReply = useServerFn(generateMeellReplyFn);
  const createCharge = useServerFn(createPixChargeFn);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todas" | "em_atendimento" | "aguardando">(
    "todas",
  );
  const [composer, setComposer] = useState("");
  const [mode, setMode] = useState<ComposerMode>("text");
  const [linkUrl, setLinkUrl] = useState("");
  const [pixProductId, setPixProductId] = useState("");
  const [pixPlanId, setPixPlanId] = useState("");
  const [senderMode, setSenderMode] = useState<"human" | "customer">("human");
  const [sending, setSending] = useState(false);
  const [aiTyping, setAiTyping] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [chatLinkOpen, setChatLinkOpen] = useState(false);
  const [chatLinkForm, setChatLinkForm] = useState({
    label: "Anúncios",
    campaignName: "",
    adName: "",
    flowName: "",
  });
  const [chatLinkUrl, setChatLinkUrl] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (window.localStorage.getItem("meell_public_chat_url") ?? ""),
  );
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const { data: conversations = [], isLoading: loadingConversations } = useQuery({
    queryKey: ["conversations", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .eq("user_id", user.id)
        .order("last_message_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const selected = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const { data: messages = [], isLoading: loadingMessages } = useQuery({
    queryKey: ["messages", selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", selectedId!)
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .limit(300);
      if (error) throw error;
      const rows = data ?? [];
      return Promise.all(
        rows.map(async (row) => ({
          ...row,
          signedUrl: row.media_path
            ? await getSignedMediaUrl(row.media_path)
            : row.media_url || undefined,
        })),
      );
    },
  });

  const { data: scripts = [] } = useQuery({
    queryKey: ["scripts", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("sales_scripts")
        .select("id, name")
        .eq("user_id", user.id);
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
  const { data: plans = [] } = useQuery({
    queryKey: ["product-plans", user.id],
    enabled: Boolean(pixProductId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_plans")
        .select("id, product_id, name, price, promo_price")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .eq("product_id", pixProductId)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: profile } = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("ai_enabled")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  // Realtime: conversas da loja + mensagens da conversa aberta (sem canais duplicados).
  useEffect(() => {
    const channel = supabase.channel(`meell-inbox-${user.id}-${channelId}`);
    channel
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations", filter: `user_id=eq.${user.id}` },
        () => {
          queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `user_id=eq.${user.id}` },
        (payload) => {
          const row = payload.new as MessageRow;
          if (row.conversation_id === selectedId) {
            queryClient.invalidateQueries({ queryKey: ["messages", selectedId] });
            if (row.sender_type === "customer" && profile?.ai_enabled !== false) {
              setAiTyping(true);
              window.setTimeout(() => setAiTyping(false), 1400);
            }
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user.id, channelId, selectedId, profile?.ai_enabled, queryClient]);

  useEffect(() => {
    if (!selected) {
      setActiveConversation(null);
      return;
    }
    setActiveConversation({
      conversationId: selected.id,
      customerName: selected.customer_name,
      funnelStage: selected.funnel_stage,
      aiAutoEnabled: selected.ai_auto_enabled,
      onToggleConversationAi: (enabled) => {
        void supabase
          .from("conversations")
          .update({ ai_auto_enabled: enabled })
          .eq("id", selected.id)
          .eq("user_id", user.id)
          .then(({ error }) => {
            if (error) toast.error(error.message);
            else queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
          });
      },
      onTakeOverManual: () => {
        void supabase
          .from("conversations")
          .update({ ai_auto_enabled: false, status: "em_atendimento" })
          .eq("id", selected.id)
          .eq("user_id", user.id)
          .then(() => queryClient.invalidateQueries({ queryKey: ["conversations", user.id] }));
      },
      onInsertSuggestion: (text) => {
        setComposer(text);
        setMode("text");
      },
    });
    return () => setActiveConversation(null);
  }, [
    selected?.id,
    selected?.customer_name,
    selected?.funnel_stage,
    selected?.ai_auto_enabled,
    setActiveConversation,
    user.id,
    queryClient,
  ]);

  useEffect(() => {
    const requested = sessionStorage.getItem("meell_open_conversation");
    if (!requested || conversations.length === 0) return;
    sessionStorage.removeItem("meell_open_conversation");
    if (conversations.some((conversation) => conversation.id === requested)) {
      setSelectedId(requested);
    }
  }, [conversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, aiTyping]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const filteredConversations = conversations.filter((c) => {
    const matchesSearch = `${c.customer_name} ${c.customer_phone} ${c.last_message_preview}`
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesStatus = statusFilter === "todas" || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  async function insertCustomerMessage(text: string) {
    if (!selected) return;
    const { error } = await supabase.from("messages").insert({
      conversation_id: selected.id,
      user_id: user.id,
      sender_type: "customer",
      content: text,
      media_type: "text",
      delivery_status: "delivered",
    });
    if (error) throw error;
    await supabase
      .from("conversations")
      .update({
        last_message_preview: text.slice(0, 140),
        last_message_at: new Date().toISOString(),
        unread_count: 0,
      })
      .eq("id", selected.id)
      .eq("user_id", user.id);
    queryClient.invalidateQueries({ queryKey: ["messages", selected.id] });
    queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
  }

  const sendViaOperator = useMutation({
    mutationFn: (input: {
      content: string;
      mediaType: "text" | "image" | "video" | "audio" | "document" | "link";
      mediaPath?: string | null;
      mediaUrl?: string | null;
      mediaName?: string | null;
      audioDurationSeconds?: number | null;
    }) => sendOperatorMessageFn({ data: { conversationId: selectedId!, ...input } }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["messages", selectedId] });
      queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
      if (res.deliveredExternally) toast.success("Mensagem enviada pelo WhatsApp.");
      else toast.success("Mensagem registrada no atendimento interno.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Falha ao enviar mensagem."),
  });

  const createPix = useMutation({
    mutationFn: (input: { productId: string; planId: string | null }) =>
      createCharge({
        data: {
          conversationId: selectedId!,
          productId: input.productId,
          planId: input.planId,
        },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["messages", selectedId] });
      queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
      queryClient.invalidateQueries({ queryKey: ["pix-charge", res.card.chargeId] });
      if (res.deliveredExternally) toast.success("PIX enviado pelo WhatsApp.");
      else toast.success("Cartão PIX registrado na conversa.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Falha ao gerar o PIX."),
  });

  async function handleSend() {
    if (!selected || sending) return;
    if (mode === "pix") {
      if (!pixProductId) {
        toast.error("Selecione o produto para gerar o PIX.");
        return;
      }
      setSending(true);
      try {
        await createPix.mutateAsync({
          productId: pixProductId,
          planId: pixPlanId || null,
        });
        setComposer("");
        setMode("text");
      } finally {
        setSending(false);
      }
      return;
    }
    const text = composer.trim();
    if (mode === "link") {
      if (!/^https:\/\//i.test(linkUrl.trim())) {
        toast.error("Informe um link válido começando com https://.");
        return;
      }
    }
    if (!text && (mode === "text" || mode === "link") && !linkUrl.trim()) {
      toast.error("Escreva uma mensagem antes de enviar.");
      return;
    }
    setSending(true);
    try {
      if (selected.channel !== "simulacao_interna" || senderMode === "human") {
        await sendViaOperator.mutateAsync({
          content: text || (mode === "link" ? "Confira este link:" : ""),
          mediaType: mode === "link" ? "link" : "text",
          mediaUrl: mode === "link" ? linkUrl.trim() : null,
        });
      } else {
        await insertCustomerMessage(text);
        if (selected.ai_auto_enabled && profile?.ai_enabled !== false) {
          setAiTyping(true);
          try {
            const reply = await generateReply({ data: { conversationId: selected.id } });
            if (reply.needsHumanHandoff) {
              toast.info(
                `Encaminhado para humano: ${reply.handoffReason || "fora da base conhecida"}`,
              );
            }
            queryClient.invalidateQueries({ queryKey: ["messages", selected.id] });
            queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "A IA não conseguiu responder.");
          } finally {
            setAiTyping(false);
          }
        }
      }
      setComposer("");
      setLinkUrl("");
      setMode("text");
    } finally {
      setSending(false);
    }
  }

  async function handleAttachment(file: File | undefined) {
    if (!file || !selected) return;
    setSending(true);
    try {
      const uploaded = await uploadUserMedia({ userId: user.id, folder: "chat", file });
      const mediaType: "image" | "video" | "audio" | "document" = file.type.startsWith("image/")
        ? "image"
        : file.type.startsWith("video/")
          ? "video"
          : file.type.startsWith("audio/")
            ? "audio"
            : "document";
      await sendViaOperator.mutateAsync({
        content: composer.trim() || file.name,
        mediaType,
        mediaPath: uploaded.path,
        mediaName: file.name,
      });
      setComposer("");
    } finally {
      setSending(false);
    }
  }

  async function toggleRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      toast.error("Este navegador não suporta gravação de áudio.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      setRecordSeconds(0);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size === 0) return;
        const file = new File([blob], `audio-${Date.now()}.webm`, { type: blob.type });
        await handleAttachment(file);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      toast.error("Permissão de microfone negada ou indisponível.");
    }
  }

  const createConversation = useMutation({
    mutationFn: async () => {
      if (!newName.trim()) throw new Error("Informe o nome da cliente.");
      const { data, error } = await supabase
        .from("conversations")
        .insert({
          user_id: user.id,
          customer_name: newName.trim(),
          customer_phone: newPhone.replace(/\D/g, ""),
          channel: "simulacao_interna",
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
      setSelectedId(id);
      setNewOpen(false);
      setNewName("");
      setNewPhone("");
      toast.success("Conversa interna criada.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao criar conversa."),
  });

  const updateConversation = useCallback(
    async (patch: Partial<Conversation>) => {
      if (!selected) return;
      const { error } = await supabase
        .from("conversations")
        .update(patch)
        .eq("id", selected.id)
        .eq("user_id", user.id);
      if (error) toast.error(error.message);
      else queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
    },
    [selected, user.id, queryClient],
  );

  const chatLinkQuery = useQuery({
    queryKey: ["public-chat-link", user.id],
    queryFn: () => getPublicChatLinkFn(),
    enabled: chatLinkOpen,
    retry: false,
  });

  const createChatLink = useMutation({
    mutationFn: () => createPublicChatLinkFn({ data: chatLinkForm }),
    onSuccess: (result) => {
      setChatLinkUrl(result.url);
      try {
        window.localStorage.setItem("meell_public_chat_url", result.url);
      } catch {
        // localStorage indisponível: o link continua visível nesta sessão.
      }
      void chatLinkQuery.refetch();
      toast.success("Link do chat criado. Copie e cole nos seus anúncios.");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Não foi possível criar o link."),
  });

  const revokeChatLink = useMutation({
    mutationFn: (id: string) => revokePublicChatLinkFn({ data: { id } }),
    onSuccess: () => {
      setChatLinkUrl("");
      try {
        window.localStorage.removeItem("meell_public_chat_url");
      } catch {
        // Sem localStorage: nada a limpar.
      }
      void chatLinkQuery.refetch();
      toast.success("Link revogado. Links antigos não abrem mais o chat.");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Não foi possível revogar o link."),
  });

  const chatLinkError = chatLinkQuery.error instanceof Error ? chatLinkQuery.error.message : "";
  const chatLinkNeedsSql =
    /public_chat_links|does not exist|42P01/i.test(chatLinkError) && !chatLinkQuery.data;

  async function copyChatLink() {
    if (!chatLinkUrl) return;
    try {
      await navigator.clipboard.writeText(chatLinkUrl);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto manualmente.");
    }
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[560px] w-full overflow-hidden">
      {/* Coluna 1 — conversas */}
      <aside className="flex w-full shrink-0 flex-col border-r bg-card md:w-80 lg:w-96">
        <div className="space-y-3 border-b p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold">Conversas</h2>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                title="Link do chat para anúncios"
                onClick={() => setChatLinkOpen(true)}
              >
                <Link2 className="size-3.5" />
                <span className="hidden sm:inline">Link do chat</span>
              </Button>
              <Button size="sm" variant="brand" onClick={() => setNewOpen(true)}>
                <Plus className="size-3.5" /> Nova
              </Button>
            </div>
          </div>
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Buscar conversa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-1">
            {(["todas", "em_atendimento", "aguardando"] as const).map((status) => (
              <Button
                key={status}
                size="sm"
                variant={statusFilter === status ? "secondary" : "ghost"}
                className="flex-1 text-[11px]"
                onClick={() => setStatusFilter(status)}
              >
                {status === "todas"
                  ? "Todas"
                  : status === "em_atendimento"
                    ? "Ativas"
                    : "Aguardando"}
              </Button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loadingConversations ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-secondary/50" />
              ))}
            </div>
          ) : filteredConversations.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              Nenhuma conversa encontrada.
            </p>
          ) : (
            filteredConversations.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setSelectedId(conversation.id)}
                className={`flex w-full items-start gap-3 border-b p-3 text-left transition-colors ${selectedId === conversation.id ? "bg-brand-lilac/60" : "hover:bg-secondary/60"}`}
              >
                <Avatar className="size-10">
                  <AvatarFallback className="bg-brand-lilac text-xs font-bold text-primary">
                    {initials(conversation.customer_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{conversation.customer_name}</p>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {formatTimeBR(conversation.last_message_at)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {conversation.last_message_preview || "Sem mensagens ainda"}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      {FUNNEL_STAGE_LABELS[conversation.funnel_stage] ?? conversation.funnel_stage}
                    </Badge>
                    {conversation.unread_count > 0 && (
                      <Badge className="text-[10px]">{conversation.unread_count}</Badge>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Coluna 2 — conversa */}
      <section className="flex min-w-0 flex-1 flex-col">
        {!selected ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-brand-lilac">
              <Bot className="size-8 text-primary" />
            </div>
            <p className="font-display text-lg font-bold">Selecione uma conversa</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              As mensagens, anexos e o contexto da cliente aparecem aqui. Crie uma conversa interna
              para testar o atendimento com a Meell IA.
            </p>
            <div className="meell-card w-full max-w-md space-y-2 p-4 text-left">
              <p className="font-display text-sm font-bold">Divulgue o chat nos anúncios</p>
              <p className="text-xs text-muted-foreground">
                Gere o link público da Meell IA: cada clique abre uma conversa nova que aparece aqui
                na central.
              </p>
              <Button variant="brand" size="sm" onClick={() => setChatLinkOpen(true)}>
                <Link2 className="size-4" /> Ver link do chat
              </Button>
            </div>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b bg-card px-4 py-2.5">
              <Avatar className="size-9">
                <AvatarFallback className="bg-brand-lilac text-xs font-bold text-primary">
                  {initials(selected.customer_name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{selected.customer_name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {selected.channel === "whatsapp"
                    ? "WhatsApp Business"
                    : selected.channel === "web_chat"
                      ? "Chat web (anúncios)"
                      : "Atendimento interno"}
                  {" · "}
                  {CONVERSATION_STATUS_LABELS[selected.status] ?? selected.status}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden text-[11px] text-muted-foreground sm:inline">
                  IA nesta conversa
                </span>
                <Switch
                  checked={selected.ai_auto_enabled}
                  onCheckedChange={(v) => void updateConversation({ ai_auto_enabled: v })}
                  aria-label="Ativar IA na conversa"
                />
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(circle_at_top_left,rgba(240,225,255,0.35),transparent_45%)] p-4">
              <div className="mx-auto max-w-3xl space-y-3">
                <p className="text-center text-[11px] text-muted-foreground">
                  Histórico real da conversa ·{" "}
                  {new Date(selected.created_at).toLocaleDateString("pt-BR")}
                </p>
                {loadingMessages ? (
                  <div className="space-y-2">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-12 animate-pulse rounded-xl bg-secondary/50" />
                    ))}
                  </div>
                ) : messages.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted-foreground">
                    Nenhuma mensagem trocada. Envie a primeira mensagem abaixo.
                  </p>
                ) : (
                  messages.map((message) => {
                    const outbound = message.sender_type !== "customer";
                    return (
                      <div
                        key={message.id}
                        className={`flex ${outbound ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[85%] space-y-1 rounded-2xl px-3 py-2 text-sm shadow-xs sm:max-w-[70%] ${
                            outbound
                              ? "rounded-br-sm bg-brand-lilac text-foreground"
                              : "rounded-bl-sm bg-card text-card-foreground"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
                            {message.sender_type === "ai" ? (
                              <Bot className="size-3" />
                            ) : message.sender_type === "human" ? (
                              <UserRound className="size-3" />
                            ) : null}
                            <span>
                              {message.sender_type === "ai"
                                ? "Meell IA"
                                : message.sender_type === "human"
                                  ? "Você"
                                  : selected.customer_name}
                            </span>
                          </div>
                          <MessageContent message={message} />
                          <div className="flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
                            {formatTimeBR(message.created_at)}
                            {message.delivery_status === "failed" && (
                              <span className="text-destructive">· falha no envio</span>
                            )}
                            {message.delivery_status === "sending" && (
                              <Loader2 className="size-3 animate-spin" />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {(aiTyping || sendViaOperator.isPending) && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Bot className="size-4 text-primary" />
                    {aiTyping ? "Meell IA está digitando..." : "Enviando..."}
                    <span className="flex gap-0.5">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="size-1 animate-bounce rounded-full bg-primary"
                          style={{ animationDelay: `${i * 120}ms` }}
                        />
                      ))}
                    </span>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </div>

            <div className="border-t bg-card p-3">
              <div className="mx-auto max-w-3xl space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["text", "pix", "file", "link", "audio"] as ComposerMode[]).map((item) => (
                    <Button
                      key={item}
                      size="sm"
                      variant={mode === item ? "secondary" : "ghost"}
                      onClick={() => setMode(item)}
                      className="text-[11px]"
                    >
                      {item === "text" ? (
                        <MoreHorizontal className="size-3.5" />
                      ) : item === "pix" ? (
                        <QrCode className="size-3.5" />
                      ) : item === "file" ? (
                        <Paperclip className="size-3.5" />
                      ) : item === "link" ? (
                        <Link2 className="size-3.5" />
                      ) : (
                        <Mic className="size-3.5" />
                      )}
                      {item === "text"
                        ? "Texto"
                        : item === "pix"
                          ? "PIX"
                          : item === "file"
                            ? "Arquivo"
                            : item === "link"
                              ? "Link"
                              : "Áudio"}
                    </Button>
                  ))}
                  {selected.channel === "simulacao_interna" && (
                    <div className="ml-auto flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px]">
                      <span
                        className={
                          senderMode === "human"
                            ? "font-bold text-primary"
                            : "text-muted-foreground"
                        }
                      >
                        Atendente
                      </span>
                      <Switch
                        checked={senderMode === "customer"}
                        onCheckedChange={(v) => setSenderMode(v ? "customer" : "human")}
                        aria-label=" alternar para simular cliente"
                      />
                      <span
                        className={
                          senderMode === "customer"
                            ? "font-bold text-primary"
                            : "text-muted-foreground"
                        }
                      >
                        Cliente (teste IA)
                      </span>
                    </div>
                  )}
                </div>

                {mode === "text" && (
                  <Textarea
                    rows={2}
                    placeholder={
                      senderMode === "customer"
                        ? "Digite como a cliente para testar a IA..."
                        : "Escreva sua mensagem..."
                    }
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                  />
                )}
                {mode === "link" && (
                  <div className="space-y-2">
                    <Input
                      type="text"
                      placeholder="https://..."
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                    />
                    <Input
                      placeholder="Legenda (opcional)"
                      value={composer}
                      onChange={(e) => setComposer(e.target.value)}
                    />
                  </div>
                )}
                {mode === "pix" && (
                  <div className="space-y-2 rounded-xl border border-brand-pink/30 bg-brand-pink/5 p-2">
                    <p className="text-[11px] text-muted-foreground">
                      O PIX é o fechamento padrão: escolha o produto e, se houver, o plano. A chave
                      configurada e o valor aparecem no cartão dentro da conversa.
                    </p>
                    <select
                      aria-label="Produto para cobrança PIX"
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                      value={pixProductId}
                      onChange={(e) => {
                        setPixProductId(e.target.value);
                        setPixPlanId("");
                      }}
                    >
                      <option value="">Selecione o produto</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Plano do produto"
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                      value={pixPlanId}
                      disabled={!pixProductId || plans.length === 0}
                      onChange={(e) => setPixPlanId(e.target.value)}
                    >
                      <option value="">Valor padrão do produto</option>
                      {plans.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {mode === "file" && (
                  <div className="space-y-2">
                    <Input
                      id="chat-file"
                      type="file"
                      onChange={(e) => void handleAttachment(e.target.files?.[0])}
                    />
                    <Input
                      placeholder="Legenda (opcional)"
                      value={composer}
                      onChange={(e) => setComposer(e.target.value)}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Imagens, vídeos, áudios e documentos até 25 MB, enviados ao bucket privado e
                      entregues por link assinado.
                    </p>
                  </div>
                )}
                {mode === "audio" && (
                  <div className="flex items-center gap-3 rounded-xl border p-3">
                    <Button
                      variant={recording ? "destructive" : "brand"}
                      size="sm"
                      onClick={() => void toggleRecording()}
                    >
                      {recording ? <CircleStop className="size-4" /> : <Mic className="size-4" />}
                      {recording ? "Parar e enviar" : "Gravar áudio"}
                    </Button>
                    {recording && (
                      <span className="flex items-center gap-1.5 text-xs text-destructive">
                        <span className="size-2 animate-pulse rounded-full bg-destructive" />
                        Gravando {String(Math.floor(recordSeconds / 60)).padStart(2, "0")}:
                        {String(recordSeconds % 60).padStart(2, "0")}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <p className="text-[10px] text-muted-foreground">
                    {selected.channel === "whatsapp"
                      ? "Mensagens reais são enviadas via Cloud API; falhas são marcadas no histórico."
                      : "Conversa interna: o modo Cliente testa o motor de IA com dados reais."}
                  </p>
                  <Button
                    variant="brand"
                    size="sm"
                    disabled={sending}
                    onClick={() => void handleSend()}
                  >
                    {sending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    Enviar
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Coluna 3 — contexto da cliente */}
      {selected && (
        <aside className="hidden w-72 shrink-0 overflow-y-auto border-l bg-card p-4 xl:block">
          <div className="space-y-4">
            <div className="text-center">
              <Avatar className="mx-auto size-14">
                <AvatarFallback className="bg-brand-lilac text-sm font-bold text-primary">
                  {initials(selected.customer_name)}
                </AvatarFallback>
              </Avatar>
              <p className="mt-2 font-display font-bold">{selected.customer_name}</p>
              <p className="text-xs text-muted-foreground">
                {selected.customer_phone || "Sem telefone"}
              </p>
              {selected.customer_phone && (
                <Button size="sm" variant="outline" className="mt-2" asChild>
                  <a
                    href={`https://wa.me/${selected.customer_phone.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Phone className="size-3.5" /> Abrir WhatsApp
                  </a>
                </Button>
              )}
            </div>

            <div className="space-y-2 border-t pt-3">
              <Label>Etapa do funil</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-xs"
                value={selected.funnel_stage}
                onChange={(e) => void updateConversation({ funnel_stage: e.target.value })}
              >
                {Object.entries(FUNNEL_STAGE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <Label>Status</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-xs"
                value={selected.status}
                onChange={(e) => void updateConversation({ status: e.target.value })}
              >
                {Object.entries(CONVERSATION_STATUS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <Label>Script ativo</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-xs"
                value={selected.active_script_id ?? ""}
                onChange={(e) =>
                  void updateConversation({
                    active_script_id: e.target.value || null,
                    current_script_step: 0,
                  })
                }
              >
                <option value="">Nenhum</option>
                {scripts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Label>Produto de interesse</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-xs"
                value={selected.interested_product_id ?? ""}
                onChange={(e) =>
                  void updateConversation({ interested_product_id: e.target.value || null })
                }
              >
                <option value="">Nenhum</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 border-t pt-3">
              <Label>Interesse identificado</Label>
              <p className="rounded-lg bg-secondary/50 p-2 text-xs text-muted-foreground">
                {selected.interest_summary || "Ainda não identificado pela Meell IA."}
              </p>
              <Label>Observações internas</Label>
              <Textarea
                rows={4}
                defaultValue={selected.notes}
                key={selected.id}
                placeholder="Notas da equipe sobre esta cliente..."
                onBlur={(e) => {
                  if (e.target.value !== selected.notes)
                    void updateConversation({ notes: e.target.value });
                }}
              />
              <p className="text-[10px] text-muted-foreground">
                Valor em negociação: R${" "}
                {Number(selected.potential_value).toFixed(2).replace(".", ",")}
              </p>
            </div>

            <div className="space-y-2 border-t pt-3">
              <Label className="text-xs">Registrar venda concluída</Label>
              <Input
                id="sale-value"
                type="number"
                min={0}
                step="0.01"
                placeholder="Valor real da venda (R$)"
              />
              <Button
                variant="brand"
                size="sm"
                className="w-full"
                onClick={() => {
                  const input = document.getElementById("sale-value") as HTMLInputElement | null;
                  const value = Number(input?.value ?? 0);
                  if (!Number.isFinite(value) || value <= 0) {
                    toast.error("Informe um valor maior que zero.");
                    return;
                  }
                  void updateConversation({
                    sale_closed: true,
                    sale_value: value,
                    sale_closed_at: new Date().toISOString(),
                    status: "finalizada",
                    funnel_stage: "venda_concluida",
                  }).then(() => {
                    toast.success("Venda registrada no dashboard.");
                    queryClient.invalidateQueries({ queryKey: ["dashboard", user.id] });
                  });
                }}
              >
                Confirmar venda
              </Button>
            </div>
          </div>
        </aside>
      )}

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova conversa interna</DialogTitle>
            <DialogDescription>
              Cria uma conversa real no banco para testar o atendimento e a Meell IA. Não envia
              mensagens externas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Nome da cliente *</Label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Telefone (opcional)</Label>
              <Input
                inputMode="numeric"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNewOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="brand"
              disabled={createConversation.isPending}
              onClick={() => createConversation.mutate()}
            >
              {createConversation.isPending && <Loader2 className="size-4 animate-spin" />} Criar
              conversa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={chatLinkOpen} onOpenChange={setChatLinkOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Link do chat para anúncios</DialogTitle>
            <DialogDescription>
              Cole este link nos anúncios do Meta. Cada clique abre uma conversa nova com a Meell IA
              no navegador, e ela aparece aqui na central como “Chat web”.
            </DialogDescription>
          </DialogHeader>

          {chatLinkNeedsSql ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-semibold">Ative o chat público no Supabase</p>
              <p className="mt-1 text-xs">
                Aplique o arquivo <code>docs/public-chat-schema.sql</code> no SQL Editor do projeto
                Meell IA e recarregue esta página. Nenhuma tabela foi criada automaticamente.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {chatLinkQuery.data ? (
                <div className="rounded-xl border bg-secondary/40 p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">Ativo</Badge>
                    <span className="font-semibold">{chatLinkQuery.data.label}</span>
                  </div>
                  <p className="mt-2 text-muted-foreground">
                    {chatLinkQuery.data.uses_count} conversa(s) iniciada(s)
                    {chatLinkQuery.data.campaign_name
                      ? ` · campanha: ${chatLinkQuery.data.campaign_name}`
                      : ""}
                    {chatLinkQuery.data.ad_name ? ` · anúncio: ${chatLinkQuery.data.ad_name}` : ""}
                  </p>
                </div>
              ) : (
                !chatLinkQuery.isLoading && (
                  <p className="rounded-xl bg-secondary/40 p-3 text-xs text-muted-foreground">
                    Nenhum link ativo. Crie o primeiro link abaixo para divulgar nos anúncios.
                  </p>
                )
              )}

              {chatLinkUrl && (
                <div className="space-y-1.5">
                  <Label>Seu link público</Label>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={chatLinkUrl}
                      onFocus={(event) => event.currentTarget.select()}
                      aria-label="Link público do chat"
                    />
                    <Button
                      variant="brand"
                      className="shrink-0"
                      onClick={() => void copyChatLink()}
                    >
                      <Copy className="size-4" /> Copiar
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Guarde este link: ao gerar um novo, o anterior deixa de funcionar.
                  </p>
                </div>
              )}

              <div className="space-y-3 border-t pt-4">
                <p className="text-xs font-semibold">
                  {chatLinkQuery.data ? "Trocar link (campanha nova)" : "Configurar novo link"}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Rótulo</Label>
                    <Input
                      value={chatLinkForm.label}
                      onChange={(event) =>
                        setChatLinkForm({ ...chatLinkForm, label: event.target.value })
                      }
                      placeholder="Anúncios"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Campanha (opcional)</Label>
                    <Input
                      value={chatLinkForm.campaignName}
                      onChange={(event) =>
                        setChatLinkForm({ ...chatLinkForm, campaignName: event.target.value })
                      }
                      placeholder="Ex.: Meta — conversão"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Anúncio (opcional)</Label>
                    <Input
                      value={chatLinkForm.adName}
                      onChange={(event) =>
                        setChatLinkForm({ ...chatLinkForm, adName: event.target.value })
                      }
                      placeholder="Ex.: criativo vídeo 01"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Origem/fluxo (opcional)</Label>
                    <Input
                      value={chatLinkForm.flowName}
                      onChange={(event) =>
                        setChatLinkForm({ ...chatLinkForm, flowName: event.target.value })
                      }
                      placeholder="Ex.: link bio"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="brand"
                    disabled={createChatLink.isPending}
                    onClick={() => createChatLink.mutate()}
                  >
                    {createChatLink.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <RefreshCw className="size-4" />
                    )}
                    {chatLinkQuery.data ? "Gerar novo link" : "Gerar link"}
                  </Button>
                  {chatLinkQuery.data && (
                    <Button
                      variant="ghost"
                      disabled={revokeChatLink.isPending}
                      onClick={() => revokeChatLink.mutate(chatLinkQuery.data!.id)}
                    >
                      {revokeChatLink.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                      Revogar
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Campanha/anúncio/fluxo ajudam a identificar de onde veio cada venda. Se o anúncio
                  tiver UTMs, elas sobrepõem estes campos.
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MessageContent({ message }: { message: MessageRow }) {
  const url = message.signedUrl;
  if (message.media_type === "pix") {
    return <PixCard content={message.content} />;
  }
  if (message.media_type === "pix_receipt") {
    return <PixReceiptCard content={message.content} />;
  }
  if (message.media_type === "pix_status") {
    return (
      <p className="text-xs font-semibold text-emerald-600">
        Pagamento PIX confirmado pela verificação real.
      </p>
    );
  }
  if (message.media_type === "image" && url) {
    return (
      <div className="space-y-1">
        <img
          src={url}
          alt={message.media_name || "Imagem"}
          className="max-h-64 rounded-lg object-cover"
        />
        {message.content && !message.content.startsWith("[") && (
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        )}
      </div>
    );
  }
  if (message.media_type === "video" && url) {
    return (
      <div className="space-y-1">
        <video controls src={url} className="max-h-64 rounded-lg" />
        {message.content && !message.content.startsWith("[") && (
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        )}
      </div>
    );
  }
  if (message.media_type === "audio" && url) {
    return (
      <div className="space-y-1">
        <audio controls src={url} className="w-full max-w-[240px]" />
        <p className="text-[11px] text-muted-foreground">{message.media_name || "Áudio"}</p>
      </div>
    );
  }
  if (message.media_type === "document" && url) {
    return (
      <div className="flex items-center gap-2">
        <FileText className="size-4 shrink-0 text-primary" />
        <a href={url} target="_blank" rel="noreferrer" className="truncate text-primary underline">
          {message.media_name || "Documento"}
        </a>
      </div>
    );
  }
  if (message.media_type === "link" && url) {
    return (
      <div className="space-y-1">
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 text-xs text-primary underline"
        >
          <Link2 className="size-3" /> Abrir link
        </a>
      </div>
    );
  }
  return (
    <p className="whitespace-pre-wrap break-words">
      {message.media_type !== "text" && message.media_url && (
        <ImageIcon className="mr-1 inline size-3 text-muted-foreground" />
      )}
      {message.content}
    </p>
  );
}
