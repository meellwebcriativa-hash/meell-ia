import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  ExternalLink,
  FileCheck2,
  Mail,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL, formatDateTimeBR, getSignedMediaUrl } from "@/lib/storage";
import { markAccessSentFn, sendSecureInviteFn } from "@/modules/sales/invites.functions";
import type { Tables } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/vendas")({
  head: () => ({
    meta: [
      { title: "Vendas Confirmadas — Meell IA" },
      { name: "description", content: "Histórico de vendas reais, cadastro e comprovantes PIX." },
    ],
  }),
  component: SalesPage,
});

type Sale = Tables<"sales">;
type Receipt = Tables<"payment_receipts">;
type Charge = Tables<"pix_charges">;
type SaleNotification = Tables<"sale_notifications">;

const PERIODS = [
  { value: "7", label: "Últimos 7 dias" },
  { value: "30", label: "Últimos 30 dias" },
  { value: "90", label: "Últimos 90 dias" },
  { value: "all", label: "Todo o período" },
] as const;

const REGISTRATION_LABELS: Record<string, string> = {
  pending: "Cadastro pendente",
  registered: "Cadastro realizado",
  access_sent: "Acesso enviado",
};

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="meell-card p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold text-foreground">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SalesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [period, setPeriod] = useState("30");
  const [productFilter, setProductFilter] = useState("all");
  const [campaignFilter, setCampaignFilter] = useState("all");
  const [emailDrafts, setEmailDrafts] = useState<Record<string, string>>({});
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [highlighted, setHighlighted] = useState("");

  const { data: sales = [], isLoading } = useQuery({
    queryKey: ["sales", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales")
        .select("*")
        .eq("user_id", user.id)
        .order("paid_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data as Sale[];
    },
  });

  const { data: receipts = [] } = useQuery({
    queryKey: ["payment-receipts", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_receipts")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data as Receipt[];
    },
  });

  const { data: charges = [] } = useQuery({
    queryKey: ["pix-charges-all", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pix_charges")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data as Charge[];
    },
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ["sale-notifications", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sale_notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as SaleNotification[];
    },
  });

  useEffect(() => {
    const requested = sessionStorage.getItem("meell_open_sale");
    if (!requested) return;
    sessionStorage.removeItem("meell_open_sale");
    setHighlighted(requested);
    document.getElementById(`sale-${requested}`)?.scrollIntoView({ behavior: "smooth" });
  }, [sales]);

  const products = useMemo(
    () => Array.from(new Set(sales.map((sale) => sale.product_name).filter(Boolean))).sort(),
    [sales],
  );
  const campaigns = useMemo(
    () => Array.from(new Set(sales.map((sale) => sale.campaign_name).filter(Boolean))).sort(),
    [sales],
  );

  const filtered = useMemo(() => {
    const limit = period === "all" ? 0 : Date.now() - Number(period) * 86_400_000;
    return sales.filter((sale) => {
      if (limit && new Date(sale.paid_at).getTime() < limit) return false;
      if (productFilter !== "all" && sale.product_name !== productFilter) return false;
      if (campaignFilter !== "all" && sale.campaign_name !== campaignFilter) return false;
      return true;
    });
  }, [sales, period, productFilter, campaignFilter]);

  const revenue = filtered.reduce((sum, sale) => sum + Number(sale.amount), 0);
  const byProduct = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    filtered.forEach((sale) => {
      const key =
        `${sale.product_name}${sale.plan_name ? ` · ${sale.plan_name}` : ""}` || "Produto";
      const current = map.get(key) ?? { count: 0, total: 0 };
      current.count += 1;
      current.total += Number(sale.amount);
      map.set(key, current);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [filtered]);

  const pendingRegistration = filtered.filter(
    (sale) => sale.registration_status === "pending",
  ).length;
  const registered = filtered.filter((sale) => sale.registration_status !== "pending").length;
  const receiptsPending = receipts.filter((receipt) =>
    ["receipt_received", "analyzing"].includes(receipt.status),
  ).length;
  const paymentsInAnalysis = receipts.filter((receipt) =>
    ["awaiting_financial_confirmation", "awaiting_human_review"].includes(receipt.status),
  ).length;

  const invite = useMutation({
    mutationFn: (saleId: string) => sendSecureInviteFn({ data: { saleId } }),
    onSuccess: () => {
      toast.success("Convite seguro enviado. A cliente define a senha diretamente no e-mail.");
      void queryClient.invalidateQueries({ queryKey: ["sales", user.id] });
    },
    onError: (error) => toast.error(error.message),
  });
  const markSent = useMutation({
    mutationFn: (saleId: string) => markAccessSentFn({ data: { saleId } }),
    onSuccess: () => {
      toast.success("Acesso marcado como enviado.");
      void queryClient.invalidateQueries({ queryKey: ["sales", user.id] });
    },
    onError: (error) => toast.error(error.message),
  });

  async function copyText(value: string, label: string) {
    if (!value) {
      toast.error(`${label} não informado.`);
      return;
    }
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copiado!`);
  }

  async function openReceipt(receipt: Receipt | undefined) {
    if (!receipt?.storage_path) {
      toast.error("Comprovante não disponível.");
      return;
    }
    const url = await getSignedMediaUrl(receipt.storage_path);
    if (!url) {
      toast.error("Não foi possível abrir o comprovante.");
      return;
    }
    window.open(url, "_blank", "noreferrer");
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-pink)]">
          Receitas reais
        </p>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">Vendas Confirmadas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Somente pagamentos confirmados pelo gateway ou pela lojista entram aqui.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total de vendas" value={String(filtered.length)} hint="No período filtrado" />
        <Kpi label="Faturamento" value={formatBRL(revenue)} hint="Confirmado financeiramente" />
        <Kpi
          label="Cadastro da cliente"
          value={`${registered}/${filtered.length}`}
          hint={`${pendingRegistration} aguardando cadastro`}
        />
        <Kpi
          label="Comprovantes"
          value={String(receiptsPending + paymentsInAnalysis)}
          hint={`${receiptsPending} pendentes · ${paymentsInAnalysis} em análise`}
        />
      </section>

      <section className="meell-card p-5">
        <h2 className="font-display font-bold">Vendas por produto/plano</h2>
        {byProduct.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nenhuma venda no período.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {byProduct.map(([name, values]) => (
              <div
                key={name}
                className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm"
              >
                <span className="min-w-0 break-words font-medium">{name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {values.count} × {formatBRL(values.total)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="meell-card space-y-3 p-5">
        <h2 className="font-display font-bold">Filtros</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Período</Label>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Produto</Label>
            <Select value={productFilter} onValueChange={setProductFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {products.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Campanha</Label>
            <Select value={campaignFilter} onValueChange={setCampaignFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {campaigns.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      <section className="meell-card p-5">
        <h2 className="font-display font-bold">Histórico de vendas</h2>
        {isLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">Carregando vendas…</p>
        ) : filtered.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Nenhuma venda confirmada com esses filtros.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {filtered.map((sale) => {
              const receipt = receipts.find((item) => item.id === sale.receipt_id);
              const charge = charges.find((item) => item.id === sale.charge_id);
              const email = emailDrafts[sale.id] ?? sale.registration_email ?? sale.customer_email;
              return (
                <article
                  key={sale.id}
                  id={`sale-${sale.id}`}
                  className={`rounded-2xl border p-4 ${highlighted === sale.id ? "border-emerald-400 bg-emerald-50/40" : "border-border"}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-foreground">
                        {sale.customer_name || "Cliente"} • {formatBRL(Number(sale.amount))}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {sale.product_name} · {sale.plan_name || "Plano único"} ·{" "}
                        {formatDateTimeBR(sale.paid_at)} · {sale.transaction_id || "sem ID"}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Origem: {sale.campaign_name || "—"} · {sale.ad_name || "—"} ·{" "}
                        {sale.flow_name || "—"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge className="bg-emerald-100 text-emerald-700">PAGO</Badge>
                      <Badge variant="secondary">
                        {REGISTRATION_LABELS[sale.registration_status] ?? sale.registration_status}
                      </Badge>
                      {receipt && <Badge variant="outline">Comprovante recebido</Badge>}
                    </div>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <div className="space-y-1.5">
                      <Label htmlFor={`email-${sale.id}`}>E-mail para criação da conta</Label>
                      <Input
                        id={`email-${sale.id}`}
                        type="email"
                        value={email}
                        placeholder="cliente@email.com"
                        onChange={(event) =>
                          setEmailDrafts((current) => ({
                            ...current,
                            [sale.id]: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const next = email.trim();
                        if (!next) {
                          toast.error("Informe o e-mail da cliente.");
                          return;
                        }
                        void supabase
                          .from("sales")
                          .update({ registration_email: next, registration_status: "pending" })
                          .eq("id", sale.id)
                          .eq("user_id", user.id)
                          .then(({ error }) => {
                            if (error) toast.error(error.message);
                            else {
                              toast.success("E-mail de cadastro salvo.");
                              void queryClient.invalidateQueries({ queryKey: ["sales", user.id] });
                            }
                          });
                      }}
                    >
                      Salvar e-mail
                    </Button>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <div className="space-y-1.5">
                      <Label htmlFor={`url-${sale.id}`}>URL do produto / área da cliente</Label>
                      <Input
                        id={`url-${sale.id}`}
                        type="url"
                        value={urlDrafts[sale.id] ?? sale.signup_url ?? ""}
                        placeholder="https://..."
                        onChange={(event) =>
                          setUrlDrafts((current) => ({ ...current, [sale.id]: event.target.value }))
                        }
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const next = (urlDrafts[sale.id] ?? sale.signup_url ?? "").trim();
                        if (next) {
                          try {
                            if (new URL(next).protocol !== "https:") throw new Error();
                          } catch {
                            toast.error("Use uma URL HTTPS válida.");
                            return;
                          }
                        }
                        void supabase
                          .from("sales")
                          .update({ signup_url: next })
                          .eq("id", sale.id)
                          .eq("user_id", user.id)
                          .then(({ error }) => {
                            if (error) toast.error(error.message);
                            else {
                              toast.success(next ? "URL do produto salva." : "URL removida.");
                              void queryClient.invalidateQueries({ queryKey: ["sales", user.id] });
                            }
                          });
                      }}
                    >
                      Salvar URL
                    </Button>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void copyText(
                          [
                            `Nome: ${sale.customer_name}`,
                            `WhatsApp: ${sale.customer_phone}`,
                            `E-mail: ${email}`,
                            `Produto: ${sale.product_name}`,
                            `Plano: ${sale.plan_name}`,
                            `Valor: ${formatBRL(Number(sale.amount))}`,
                            `Data: ${formatDateTimeBR(sale.paid_at)}`,
                            `Transação: ${sale.transaction_id}`,
                          ].join("\n"),
                          "Dados de cadastro",
                        )
                      }
                    >
                      <Copy className="size-3.5" /> Copiar dados
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void copyText(email, "E-mail")}
                    >
                      <Mail className="size-3.5" /> Copiar e-mail
                    </Button>
                    {sale.signup_url && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => window.open(sale.signup_url, "_blank", "noreferrer")}
                      >
                        <ExternalLink className="size-3.5" /> Abrir produto
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={invite.isPending || !email.trim()}
                      onClick={() => invite.mutate(sale.id)}
                    >
                      <ShieldCheck className="size-3.5" /> Convidar a definir senha
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={markSent.isPending || sale.registration_status === "access_sent"}
                      onClick={() => markSent.mutate(sale.id)}
                    >
                      <Check className="size-3.5" /> Acesso enviado
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (sale.conversation_id) {
                          sessionStorage.setItem("meell_open_conversation", sale.conversation_id);
                        }
                        void navigate({ to: "/atendimento" });
                      }}
                    >
                      <MessageCircle className="size-3.5" /> Conversa
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void openReceipt(receipt)}>
                      <FileCheck2 className="size-3.5" /> Comprovante
                    </Button>
                    {charge?.external_id && (
                      <span className="self-center text-[11px] text-muted-foreground">
                        ID gateway: {charge.external_id}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="meell-card p-5">
        <h2 className="font-display font-bold">Central de notificações</h2>
        {notifications.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nenhuma notificação de venda ainda.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {notifications.map((notification) => (
              <div key={notification.id} className="rounded-xl border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{notification.title}</p>
                  <span className="text-[11px] text-muted-foreground">
                    {formatDateTimeBR(notification.created_at)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{notification.body}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
