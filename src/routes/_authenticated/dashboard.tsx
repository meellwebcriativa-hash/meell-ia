import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock,
  MessageSquareText,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { computeDashboardMetrics } from "@/modules/dashboard/metrics";
import { FUNNEL_STAGE_LABELS } from "@/modules/ai/types";
import { formatBRL, formatDateTimeBR } from "@/lib/storage";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Meell IA" },
      { name: "description", content: "Indicadores reais de atendimento e vendas da Meell IA." },
      { property: "og:title", content: "Dashboard — Meell IA" },
      {
        property: "og:description",
        content: "Indicadores reais de atendimento e vendas da Meell IA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = Route.useRouteContext();

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", user.id],
    queryFn: async () => {
      const [convRes, profileRes, waRes, prodCountRes, scriptCountRes, kbCountRes] =
        await Promise.all([
          supabase
            .from("conversations")
            .select(
              "id, customer_name, status, funnel_stage, sale_closed, sale_value, potential_value, sale_closed_at, created_at",
            )
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(500),
          supabase
            .from("profiles")
            .select("ai_enabled, business_name")
            .eq("id", user.id)
            .maybeSingle(),
          supabase
            .from("whatsapp_connections")
            .select("status, connected_phone")
            .eq("user_id", user.id)
            .maybeSingle(),
          supabase
            .from("products")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id),
          supabase
            .from("sales_scripts")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id),
          supabase
            .from("knowledge_items")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id),
        ]);

      const rows = convRes.data ?? [];
      const metrics = computeDashboardMetrics(rows);
      const closedSales = rows.filter((r) => r.sale_closed).slice(0, 8);

      return {
        metrics,
        closedSales,
        aiEnabled: profileRes.data?.ai_enabled ?? true,
        businessName: profileRes.data?.business_name || "Minha Loja",
        whatsappStatus: waRes.data?.status ?? "disconnected",
        whatsappPhone: waRes.data?.connected_phone ?? null,
        productsCount: prodCountRes.count ?? 0,
        scriptsCount: scriptCountRes.count ?? 0,
        knowledgeCount: kbCountRes.count ?? 0,
      };
    },
  });

  const metrics = data?.metrics;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Dashboard Principal
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Indicadores atualizados exclusivamente com os dados reais registrados na plataforma.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/produtos">Cadastrar Produto</Link>
          </Button>
          <Button asChild variant="brand" size="sm">
            <Link to="/atendimento">
              Abrir Central de Atendimento
              <ArrowUpRight className="size-4" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Status da IA e WhatsApp */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="meell-card flex items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3.5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-brand-lilac text-primary">
              <Bot className="size-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Status da Inteligência Artificial
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <span
                  className={`size-2.5 rounded-full ${
                    data?.aiEnabled ? "bg-status-online" : "bg-status-waiting"
                  }`}
                />
                <p className="font-display text-base font-bold text-foreground">
                  {isLoading
                    ? "Verificando..."
                    : data?.aiEnabled
                      ? "Meell IA Ativa e Pronta"
                      : "Meell IA Pausada"}
                </p>
              </div>
            </div>
          </div>
          <Button asChild variant="soft" size="sm">
            <Link to="/personalidade">Personalidade</Link>
          </Button>
        </div>

        <div className="meell-card flex items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3.5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-brand-rose text-brand-pink">
              <Smartphone className="size-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Status da Conexão com WhatsApp
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <span
                  className={`size-2.5 rounded-full ${
                    data?.whatsappStatus === "connected" ? "bg-status-online" : "bg-status-offline"
                  }`}
                />
                <p className="font-display text-base font-bold text-foreground">
                  {isLoading
                    ? "Verificando..."
                    : data?.whatsappStatus === "connected"
                      ? `Conectado (${data.whatsappPhone ?? ""})`
                      : "Desconectado (aguardando integração)"}
                </p>
              </div>
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/whatsapp">Configurar</Link>
          </Button>
        </div>
      </div>

      {/* 6 KPI Cards Reais */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)
        ) : (
          <>
            <KpiCard
              label="Total de conversas"
              value={String(metrics?.totalConversations ?? 0)}
              hint="Todas as conversas registradas"
              icon={MessageSquareText}
            />
            <KpiCard
              label="Clientes em atendimento"
              value={String(metrics?.activeConversations ?? 0)}
              hint="Conversas ativas no momento"
              icon={Users}
            />
            <KpiCard
              label="Atendimentos aguardando resposta"
              value={String(metrics?.waitingConversations ?? 0)}
              hint="Aguardando retorno ou intervenção humana"
              icon={Clock}
            />
            <KpiCard
              label="Vendas realizadas"
              value={formatBRL(metrics?.totalRevenue ?? 0)}
              hint={`${metrics?.salesCount ?? 0} venda(s) confirmada(s)`}
              icon={ShoppingBag}
              highlight
            />
            <KpiCard
              label="Conversas convertidas em vendas"
              value={String(metrics?.convertedConversations ?? 0)}
              hint={`Em negociação: ${formatBRL(metrics?.pipelineValue ?? 0)}`}
              icon={CheckCircle2}
            />
            <KpiCard
              label="Taxa de conversão"
              value={`${(metrics?.conversionRate ?? 0).toFixed(1)}%`}
              hint="Calculada sobre o total real de conversas"
              icon={TrendingUp}
            />
          </>
        )}
      </div>

      {/* Gráficos reais */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="meell-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                Desempenho dos últimos 7 dias
              </h2>
              <p className="text-xs text-muted-foreground">
                Conversas iniciadas vs. vendas concluídas por dia
              </p>
            </div>
            <Badge variant="secondary" className="text-[11px]">
              Dados reais
            </Badge>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics?.dailySeries ?? []}>
                <defs>
                  <linearGradient id="convGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="var(--muted-foreground)" />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12 }}
                  stroke="var(--muted-foreground)"
                />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="conversas"
                  name="Conversas"
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  fill="url(#convGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="vendas"
                  name="Vendas"
                  stroke="var(--chart-2)"
                  strokeWidth={2.5}
                  fill="url(#salesGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="meell-card p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-bold text-foreground">
              Funil de Vendas Atual
            </h2>
            <p className="text-xs text-muted-foreground">
              Distribuição real das conversas por etapa
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(metrics?.funnelBreakdown ?? []).map((f) => ({
                  name: FUNNEL_STAGE_LABELS[f.stage] ?? f.stage,
                  total: f.count,
                }))}
                layout="vertical"
                margin={{ left: 12, right: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={{ fontSize: 11 }}
                  stroke="var(--muted-foreground)"
                />
                <Tooltip />
                <Bar dataKey="total" name="Conversas" fill="var(--chart-1)" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Histórico de vendas + Prontidão da operação */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="meell-card p-5 lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                Histórico de Vendas
              </h2>
              <p className="text-xs text-muted-foreground">
                Vendas confirmadas diretamente nos atendimentos
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/atendimento">Ver conversas</Link>
            </Button>
          </div>

          {!data?.closedSales.length ? (
            <div className="rounded-xl border border-dashed bg-secondary/35 p-8 text-center">
              <p className="font-display text-sm font-semibold text-foreground">
                Nenhuma venda registrada ainda
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Assim que uma conversa for marcada como venda concluída na Central de Atendimento,
                ela aparecerá aqui com valor e data reais.
              </p>
              <Button asChild variant="brand" size="sm" className="mt-4">
                <Link to="/atendimento">Iniciar atendimento na Central</Link>
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="pb-2 font-medium">Cliente</th>
                    <th className="pb-2 font-medium">Data</th>
                    <th className="pb-2 text-right font-medium">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.closedSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-secondary/30">
                      <td className="py-2.5 font-medium text-foreground">{sale.customer_name}</td>
                      <td className="py-2.5 text-xs text-muted-foreground">
                        {formatDateTimeBR(sale.sale_closed_at ?? sale.created_at)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-primary">
                        {formatBRL(sale.sale_value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="meell-card space-y-3 p-5 lg:col-span-4">
          <h2 className="font-display text-base font-bold text-foreground">
            Prontidão da Meell IA
          </h2>
          <p className="text-xs text-muted-foreground">
            Alimente estes módulos para a Meell IA vender com máxima precisão:
          </p>
          <div className="space-y-2.5 pt-1">
            <ReadinessItem
              label="Produtos cadastrados"
              count={data?.productsCount ?? 0}
              to="/produtos"
            />
            <ReadinessItem label="Scripts de venda" count={data?.scriptsCount ?? 0} to="/scripts" />
            <ReadinessItem
              label="Itens na base de conhecimento"
              count={data?.knowledgeCount ?? 0}
              to="/conhecimento"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  highlight = false,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
}) {
  return (
    <div className="meell-card p-5 transition-transform hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <div
          className={`flex size-9 items-center justify-center rounded-xl ${
            highlight ? "meell-gradient text-primary-foreground" : "bg-brand-lilac text-primary"
          }`}
        >
          <Icon className="size-4" />
        </div>
      </div>
      <p className="mt-3 font-display text-2xl font-extrabold tracking-tight text-foreground">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function ReadinessItem({
  label,
  count,
  to,
}: {
  label: string;
  count: number;
  to: "/produtos" | "/scripts" | "/conhecimento";
}) {
  return (
    <Link
      to={to}
      className="flex items-center justify-between rounded-xl border bg-secondary/40 px-3.5 py-2.5 transition-colors hover:border-primary/30 hover:bg-brand-lilac/40"
    >
      <span className="text-sm font-medium text-foreground">{label}</span>
      <Badge variant={count > 0 ? "default" : "secondary"}>{count}</Badge>
    </Link>
  );
}
