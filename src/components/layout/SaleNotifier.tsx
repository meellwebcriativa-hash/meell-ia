import { useEffect, useId, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL, formatDateTimeBR } from "@/lib/storage";
import { playSaleSound } from "@/lib/sale-sound";
import type { Tables } from "@/integrations/supabase/types";

type SaleNotification = Tables<"sale_notifications">;

interface SaleNotifierProps {
  userId: string;
  soundEnabled: boolean;
  volume: number;
}

interface SalePayload {
  saleId?: string;
  conversationId?: string;
  chargeId?: string;
  customer?: { name?: string; phone?: string; email?: string };
  purchase?: {
    product?: string;
    plan?: string;
    amount?: number;
    paidAt?: string;
    transactionId?: string;
  };
  origin?: { campaign?: string; ad?: string; flow?: string };
  registration?: { email?: string; status?: string; signupUrl?: string };
}

function readPayload(value: unknown): SalePayload {
  return value && typeof value === "object" ? (value as SalePayload) : {};
}

/** Escuta vendas confirmadas em tempo real e exibe o alerta destacado. */
export function SaleNotifier({ userId, soundEnabled, volume }: SaleNotifierProps) {
  const channelId = useId().replace(/:/g, "");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const playedRef = useRef<Set<string>>(new Set());

  const { data: notifications = [] } = useQuery({
    queryKey: ["sale-notifications", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sale_notifications")
        .select("id,title,body,payload,kind,created_at,read_at,sale_id")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data as SaleNotification[];
    },
  });

  async function announce(notification: SaleNotification, playSound: boolean) {
    if (playedRef.current.has(notification.id)) return;
    playedRef.current.add(notification.id);

    if (playSound && soundEnabled) {
      const seenKey = `meell_sale_sound_${notification.id}`;
      if (!sessionStorage.getItem(seenKey)) {
        sessionStorage.setItem(seenKey, "1");
        await playSaleSound(volume);
      }
    }

    const payload = readPayload(notification.payload);
    const customer = payload.customer ?? {};
    const purchase = payload.purchase ?? {};
    const origin = payload.origin ?? {};
    const registration = payload.registration ?? {};
    const registrationEmail = registration.email ?? customer.email ?? "";

    toast.custom(
      () => (
        <div className="w-[min(420px,calc(100vw-2rem))] rounded-2xl border border-emerald-200 bg-white p-4 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <p className="text-base font-extrabold tracking-tight text-emerald-700">
              💰 VENDA REALIZADA!
            </p>
            <Badge className="bg-emerald-100 text-emerald-700">
              {formatBRL(purchase.amount ?? 0)}
            </Badge>
          </div>

          <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
            <p>
              <strong className="text-foreground">CLIENTE:</strong> {customer.name || "—"} •{" "}
              {customer.phone || "sem telefone"} • {customer.email || "sem e-mail"}
            </p>
            <p>
              <strong className="text-foreground">COMPRA:</strong> {purchase.product || "Produto"} ·{" "}
              {purchase.plan || "Plano"} · {formatBRL(purchase.amount ?? 0)} ·{" "}
              {formatDateTimeBR(purchase.paidAt ?? null)} · PAGO ·{" "}
              {purchase.transactionId || "sem identificador"}
            </p>
            <p>
              <strong className="text-foreground">ORIGEM:</strong> {origin.campaign || "—"} ·{" "}
              {origin.ad || "—"} · {origin.flow || "—"}
            </p>
            <p>
              <strong className="text-foreground">CADASTRO:</strong>{" "}
              {registrationEmail || "e-mail não informado"} ·{" "}
              {registration.status === "access_sent"
                ? "Acesso enviado"
                : registration.status === "registered"
                  ? "Cadastro realizado"
                  : "Cadastro pendente"}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {registrationEmail && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard?.writeText(registrationEmail);
                  toast.success("E-mail copiado!");
                }}
              >
                <Copy className="size-3.5" /> Copiar e-mail
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (payload.conversationId) {
                  sessionStorage.setItem("meell_open_conversation", payload.conversationId);
                }
                void navigate({ to: "/atendimento" });
                toast.dismiss();
              }}
            >
              <MessageCircle className="size-3.5" /> Abrir conversa
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (payload.saleId) sessionStorage.setItem("meell_open_sale", payload.saleId);
                void navigate({ to: "/vendas" });
                toast.dismiss();
              }}
            >
              <ExternalLink className="size-3.5" /> Ver venda
            </Button>
          </div>
        </div>
      ),
      { duration: 20000, id: `sale-${notification.id}` },
    );
  }

  useEffect(() => {
    const latest = notifications.find((item) => item.kind === "sale_confirmed");
    if (!latest) return;
    const age = Date.now() - new Date(latest.created_at).getTime();
    if (age < 90_000) void announce(latest, true);
    // Só no mount: notificações novas chegam pelo Realtime abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel(`meell-sales-${userId}-${channelId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "sale_notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const notification = payload.new as SaleNotification;
          void queryClient.invalidateQueries({ queryKey: ["sale-notifications", userId] });
          void queryClient.invalidateQueries({ queryKey: ["dashboard", userId] });
          void announce(notification, true);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, channelId, soundEnabled, volume]);

  const unread = notifications.filter((item) => !item.read_at).length;

  return (
    <Button
      variant="ghost"
      size="icon"
      className="relative size-9 rounded-full"
      aria-label="Central de vendas e notificações"
      title="Central de vendas e notificações"
      onClick={() => {
        void supabase
          .from("sale_notifications")
          .update({ read_at: new Date().toISOString() })
          .eq("user_id", userId)
          .is("read_at", null)
          .then(() => queryClient.invalidateQueries({ queryKey: ["sale-notifications", userId] }));
        void navigate({ to: "/vendas" });
      }}
    >
      <Bell className="size-4" />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-[var(--brand-pink)] px-1 text-[9px] font-bold text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Button>
  );
}

export function SaleSoundTestButton({ volume }: { volume: number }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        void playSaleSound(volume).then((ok) => {
          if (ok) toast.success("Som de venda tocado.");
          else
            toast.error("O navegador bloqueou o áudio. Interaja com a página e tente novamente.");
        });
      }}
    >
      <Check className="size-3.5" /> Testar som
    </Button>
  );
}
