export interface ConversationMetricRow {
  id: string;
  status: string;
  funnel_stage: string;
  sale_closed: boolean;
  sale_value: number | string | null;
  potential_value: number | string | null;
  sale_closed_at: string | null;
  created_at: string;
  customer_name: string;
}

export interface DailyPerformancePoint {
  dateKey: string;
  label: string;
  conversas: number;
  vendas: number;
  receita: number;
}

export interface DashboardMetrics {
  totalConversations: number;
  activeConversations: number;
  waitingConversations: number;
  closedConversations: number;
  salesCount: number;
  convertedConversations: number;
  conversionRate: number;
  totalRevenue: number;
  pipelineValue: number;
  dailySeries: DailyPerformancePoint[];
  funnelBreakdown: Array<{ stage: string; count: number }>;
}

function toNumber(v: number | string | null | undefined): number {
  const n = typeof v === "string" ? Number(v) : (v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function computeDashboardMetrics(
  rows: ConversationMetricRow[],
  referenceDate: Date = new Date(),
): DashboardMetrics {
  const totalConversations = rows.length;
  const activeConversations = rows.filter((r) => r.status === "em_atendimento").length;
  const waitingConversations = rows.filter((r) => r.status === "aguardando").length;
  const closedConversations = rows.filter((r) => r.status === "finalizada").length;

  const convertedRows = rows.filter((r) => r.sale_closed);
  const convertedConversations = convertedRows.length;
  const salesCount = convertedConversations;
  const conversionRate =
    totalConversations > 0
      ? Math.round((convertedConversations / totalConversations) * 1000) / 10
      : 0;

  const totalRevenue = convertedRows.reduce((sum, r) => sum + toNumber(r.sale_value), 0);
  const pipelineValue = rows
    .filter((r) => !r.sale_closed && r.status !== "finalizada")
    .reduce((sum, r) => sum + toNumber(r.potential_value), 0);

  // Build last 7 days real series (no fabricated data)
  const dailyMap = new Map<string, DailyPerformancePoint>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(referenceDate);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    dailyMap.set(key, { dateKey: key, label, conversas: 0, vendas: 0, receita: 0 });
  }

  for (const row of rows) {
    const createdKey = row.created_at.slice(0, 10);
    const point = dailyMap.get(createdKey);
    if (point) {
      point.conversas += 1;
    }
    if (row.sale_closed) {
      const saleKey = (row.sale_closed_at ?? row.created_at).slice(0, 10);
      const salePoint = dailyMap.get(saleKey);
      if (salePoint) {
        salePoint.vendas += 1;
        salePoint.receita += toNumber(row.sale_value);
      }
    }
  }

  const stageCounts = new Map<string, number>();
  for (const row of rows) {
    stageCounts.set(row.funnel_stage, (stageCounts.get(row.funnel_stage) ?? 0) + 1);
  }

  const funnelOrder = [
    "recepcao",
    "identificacao",
    "apresentacao",
    "beneficios",
    "duvidas",
    "fechamento",
    "checkout",
    "venda_concluida",
  ];

  const funnelBreakdown = funnelOrder.map((stage) => ({
    stage,
    count: stageCounts.get(stage) ?? 0,
  }));

  return {
    totalConversations,
    activeConversations,
    waitingConversations,
    closedConversations,
    salesCount,
    convertedConversations,
    conversionRate,
    totalRevenue,
    pipelineValue,
    dailySeries: Array.from(dailyMap.values()),
    funnelBreakdown,
  };
}
