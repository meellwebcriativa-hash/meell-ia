import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleDollarSign, Copy, Loader2, Plus, QrCode, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { getPixIntegrationStatusFn, updatePixChargeStatusFn } from "@/modules/pix/pix.functions";
import {
  formatPixBRL,
  formatPixExpiry,
  PIX_KEY_TYPES,
  PIX_KEY_TYPE_LABELS,
  pixStatusLabel,
  type PixKeyType,
  type PixStatus,
} from "@/modules/pix/pix";

export const Route = createFileRoute("/_authenticated/pix")({
  head: () => ({
    meta: [
      { title: "PIX e Cobranças — Meell IA" },
      {
        name: "description",
        content: "Configure o PIX da loja, planos por produto e cobranças da Meell IA.",
      },
    ],
  }),
  component: PixPage,
});

interface ConfigForm {
  keyType: PixKeyType;
  pixKey: string;
  beneficiaryName: string;
  bankName: string;
  city: string;
  instructions: string;
  provider: "static" | "gateway";
  isEnabled: boolean;
}

interface PlanForm {
  id: string | null;
  productId: string;
  name: string;
  description: string;
  price: string;
  promoPrice: string;
  checkoutUrl: string;
  useCustomKey: boolean;
  keyType: PixKeyType;
  pixKey: string;
  beneficiaryName: string;
  bankName: string;
  city: string;
  instructions: string;
  sortOrder: string;
  isActive: boolean;
}

const emptyConfig: ConfigForm = {
  keyType: "email",
  pixKey: "",
  beneficiaryName: "",
  bankName: "",
  city: "",
  instructions: "",
  provider: "static",
  isEnabled: true,
};

function emptyPlan(productId = ""): PlanForm {
  return {
    id: null,
    productId,
    name: "",
    description: "",
    price: "",
    promoPrice: "",
    checkoutUrl: "",
    useCustomKey: false,
    keyType: "email",
    pixKey: "",
    beneficiaryName: "",
    bankName: "",
    city: "",
    instructions: "",
    sortOrder: "0",
    isActive: true,
  };
}

function parseMoney(raw: string): number {
  const normalized = raw.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const value = Number(normalized);
  return Number.isFinite(value) ? value : 0;
}

function PixPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [config, setConfig] = useState<ConfigForm>(emptyConfig);
  const [planDialog, setPlanDialog] = useState(false);
  const [planForm, setPlanForm] = useState<PlanForm>(emptyPlan());
  const [copiedId, setCopiedId] = useState("");

  const { data: configRow } = useQuery({
    queryKey: ["pix-config", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("pix_configs")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      return data ?? null;
    },
  });

  const { data: products = [] } = useQuery({
    queryKey: ["products", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id, name, price, promo_price")
        .eq("user_id", user.id)
        .order("name", { ascending: true });
      return data ?? [];
    },
  });

  const { data: plans = [] } = useQuery({
    queryKey: ["product-plans", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("product_plans")
        .select("*")
        .eq("user_id", user.id)
        .order("sort_order", { ascending: true });
      return data ?? [];
    },
  });

  const { data: charges = [] } = useQuery({
    queryKey: ["pix-charges", user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("pix_charges")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      return data ?? [];
    },
  });

  const { data: integration } = useQuery({
    queryKey: ["pix-integration"],
    queryFn: () => getPixIntegrationStatusFn(),
  });

  useEffect(() => {
    if (!configRow) return;
    setConfig({
      keyType: (PIX_KEY_TYPES.includes(configRow.key_type as PixKeyType)
        ? configRow.key_type
        : "email") as PixKeyType,
      pixKey: configRow.pix_key,
      beneficiaryName: configRow.beneficiary_name,
      bankName: configRow.bank_name,
      city: configRow.city,
      instructions: configRow.additional_instructions,
      provider: configRow.provider === "gateway" ? "gateway" : "static",
      isEnabled: configRow.is_enabled,
    });
  }, [configRow]);

  const planNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const plan of plans) map.set(plan.id, plan.name);
    return map;
  }, [plans]);

  const saveConfig = useMutation({
    mutationFn: async (values: ConfigForm) => {
      const payload = {
        user_id: user.id,
        key_type: values.keyType,
        pix_key: values.pixKey.trim(),
        beneficiary_name: values.beneficiaryName.trim(),
        bank_name: values.bankName.trim(),
        city: values.city.trim(),
        additional_instructions: values.instructions.trim(),
        provider: values.provider,
        is_enabled: values.isEnabled,
      };
      if (configRow?.id) {
        const { error } = await supabase
          .from("pix_configs")
          .update(payload)
          .eq("id", configRow.id)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("pix_configs").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pix-config", user.id] });
      toast.success("Configuração PIX salva.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar PIX."),
  });

  const savePlan = useMutation({
    mutationFn: async (values: PlanForm) => {
      const payload = {
        user_id: user.id,
        product_id: values.productId,
        name: values.name.trim(),
        description: values.description.trim(),
        price: parseMoney(values.price),
        promo_price: values.promoPrice.trim() ? parseMoney(values.promoPrice) : null,
        checkout_url: values.checkoutUrl.trim(),
        key_type: values.useCustomKey ? values.keyType : null,
        pix_key: values.useCustomKey ? values.pixKey.trim() : "",
        beneficiary_name: values.useCustomKey ? values.beneficiaryName.trim() : "",
        bank_name: values.useCustomKey ? values.bankName.trim() : "",
        city: values.useCustomKey ? values.city.trim() : "",
        additional_instructions: values.useCustomKey ? values.instructions.trim() : "",
        sort_order: Number(values.sortOrder) || 0,
        is_active: values.isActive,
      };
      if (values.id) {
        const { error } = await supabase
          .from("product_plans")
          .update(payload)
          .eq("id", values.id)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("product_plans").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["product-plans", user.id] });
      setPlanDialog(false);
      setPlanForm(emptyPlan(products[0]?.id ?? ""));
      toast.success("Plano PIX salvo.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar plano."),
  });

  const deletePlan = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("product_plans")
        .delete()
        .eq("id", id)
        .eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["product-plans", user.id] });
      toast.success("Plano removido.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao remover plano."),
  });

  const updateCharge = useMutation({
    mutationFn: (input: { chargeId: string; status: PixStatus }) =>
      updatePixChargeStatusFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pix-charges", user.id] });
      queryClient.invalidateQueries({ queryKey: ["pix-charge"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", user.id] });
      queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
      toast.success("Status da cobrança atualizado.");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar cobrança."),
  });

  async function copyValue(value: string, id: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(""), 2000);
      toast.success("Copiado com sucesso.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto manualmente.");
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <QrCode className="size-6 text-primary" />
          <h1 className="font-display text-2xl font-bold">PIX e Cobranças</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          O PIX é o fechamento padrão da Meell IA. Configure a chave da loja, crie planos por
          produto e acompanhe as cobranças enviadas dentro da conversa.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Badge variant={integration?.gatewayConfigured ? "default" : "secondary"}>
            Gateway dinâmico: {integration?.gatewayConfigured ? "configurado" : "não configurado"}
          </Badge>
          <Badge variant={integration?.webhookConfigured ? "default" : "secondary"}>
            Webhook de confirmação: {integration?.webhookConfigured ? "ativo" : "não configurado"}
          </Badge>
        </div>
      </header>

      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">PIX da loja</h2>
            <p className="text-xs text-muted-foreground">
              Valores usados quando o plano não tiver chave própria.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Switch
              checked={config.isEnabled}
              onCheckedChange={(checked) => setConfig({ ...config, isEnabled: checked })}
              aria-label="Ativar PIX"
            />
            {config.isEnabled ? "Ativo" : "Inativo"}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label>Tipo de chave</Label>
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={config.keyType}
              onChange={(e) => setConfig({ ...config, keyType: e.target.value as PixKeyType })}
            >
              {PIX_KEY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {PIX_KEY_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Chave PIX</Label>
            <Input
              value={config.pixKey}
              onChange={(e) => setConfig({ ...config, pixKey: e.target.value })}
              placeholder="email, CPF, CNPJ, celular ou chave aleatória"
            />
          </div>
          <div className="space-y-1">
            <Label>Nome do beneficiário</Label>
            <Input
              value={config.beneficiaryName}
              onChange={(e) => setConfig({ ...config, beneficiaryName: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>Instituição bancária</Label>
            <Input
              value={config.bankName}
              onChange={(e) => setConfig({ ...config, bankName: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>Cidade</Label>
            <Input
              value={config.city}
              onChange={(e) => setConfig({ ...config, city: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>Modo de cobrança</Label>
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={config.provider}
              onChange={(e) =>
                setConfig({ ...config, provider: e.target.value as "static" | "gateway" })
              }
            >
              <option value="static">Chave estática (sem gateway)</option>
              <option value="gateway">PIX dinâmico via gateway</option>
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2 lg:col-span-4">
            <Label>Instruções adicionais de pagamento</Label>
            <Textarea
              rows={2}
              value={config.instructions}
              onChange={(e) => setConfig({ ...config, instructions: e.target.value })}
              placeholder="Ex.: Após pagar, envie o comprovante por aqui."
            />
          </div>
        </div>
        {config.provider === "gateway" && !integration?.gatewayConfigured && (
          <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            O modo dinâmico exige `PIX_GATEWAY_URL` e `PIX_GATEWAY_TOKEN` no servidor. Sem eles, a
            IA encaminha o atendimento para a lojista em vez de inventar uma cobrança.
          </p>
        )}
        <div className="mt-4 flex justify-end">
          <Button
            variant="brand"
            onClick={() => saveConfig.mutate(config)}
            disabled={saveConfig.isPending}
          >
            {saveConfig.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Salvar configuração
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Planos por produto</h2>
            <p className="text-xs text-muted-foreground">
              Cada plano pode ter valor, checkout alternativo e chave PIX própria.
            </p>
          </div>
          <Button
            variant="brand"
            size="sm"
            onClick={() => {
              setPlanForm(emptyPlan(products[0]?.id ?? ""));
              setPlanDialog(true);
            }}
          >
            <Plus className="size-4" /> Novo plano
          </Button>
        </div>
        {plans.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nenhum plano cadastrado. Crie planos para apresentar opções antes do PIX.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <article key={plan.id} className="rounded-xl border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge variant={plan.is_active ? "default" : "secondary"}>
                      {plan.is_active ? "Ativo" : "Inativo"}
                    </Badge>
                    <h3 className="mt-1 font-semibold">{plan.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {products.find((p) => p.id === plan.product_id)?.name ?? "Produto removido"}
                    </p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remover plano ${plan.name}`}
                    onClick={() => deletePlan.mutate(plan.id)}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
                <p className="mt-2 text-lg font-bold text-primary">
                  {formatPixBRL(Number(plan.promo_price ?? plan.price))}
                </p>
                {plan.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {plan.description}
                  </p>
                )}
                <div className="mt-3 flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPlanForm({
                        id: plan.id,
                        productId: plan.product_id,
                        name: plan.name,
                        description: plan.description,
                        price: String(plan.price),
                        promoPrice: plan.promo_price != null ? String(plan.promo_price) : "",
                        checkoutUrl: plan.checkout_url,
                        useCustomKey: Boolean(plan.pix_key),
                        keyType: (PIX_KEY_TYPES.includes(plan.key_type as PixKeyType)
                          ? plan.key_type
                          : config.keyType) as PixKeyType,
                        pixKey: plan.pix_key,
                        beneficiaryName: plan.beneficiary_name,
                        bankName: plan.bank_name,
                        city: plan.city,
                        instructions: plan.additional_instructions,
                        sortOrder: String(plan.sort_order),
                        isActive: plan.is_active,
                      });
                      setPlanDialog(true);
                    }}
                  >
                    Editar
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <CircleDollarSign className="size-5 text-primary" /> Cobranças recentes
          </h2>
          <p className="text-xs text-muted-foreground">
            Pagamentos só são marcados como pagos por webhook do gateway ou confirmação manual da
            lojista — nunca apenas porque a cliente disse que pagou.
          </p>
        </div>
        {charges.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nenhuma cobrança PIX criada ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {charges.map((charge) => (
              <article
                key={charge.id}
                className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{charge.product_name}</span>
                    {charge.plan_name && (
                      <span className="text-xs text-muted-foreground">· {charge.plan_name}</span>
                    )}
                    <Badge variant={charge.status === "paid" ? "default" : "secondary"}>
                      {pixStatusLabel(charge.status)}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatPixBRL(Number(charge.amount))} · {charge.customer_name || "Sem nome"} ·{" "}
                    {new Date(charge.created_at).toLocaleString("pt-BR")} ·{" "}
                    {formatPixExpiry(charge.expires_at)}
                  </p>
                  <p className="truncate font-mono text-[10px] text-muted-foreground">
                    {charge.pix_key}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void copyValue(charge.pix_key, charge.id)}
                  >
                    {copiedId === charge.id ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    Copiar chave
                  </Button>
                  {charge.status === "pending" && (
                    <>
                      <Button
                        size="sm"
                        variant="brand"
                        onClick={() => updateCharge.mutate({ chargeId: charge.id, status: "paid" })}
                        disabled={updateCharge.isPending}
                      >
                        Confirmar pagamento
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          updateCharge.mutate({ chargeId: charge.id, status: "cancelled" })
                        }
                        disabled={updateCharge.isPending}
                      >
                        Cancelar
                      </Button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Dialog open={planDialog} onOpenChange={setPlanDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{planForm.id ? "Editar plano" : "Novo plano PIX"}</DialogTitle>
            <DialogDescription>
              O plano é apresentado pela IA antes da chave PIX e pode sobrescrever a chave da loja.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label>Produto</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                value={planForm.productId}
                onChange={(e) => setPlanForm({ ...planForm, productId: e.target.value })}
              >
                <option value="">Selecione o produto</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Nome do plano</Label>
              <Input
                value={planForm.name}
                onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                placeholder="Ex.: Mensal"
              />
            </div>
            <div className="space-y-1">
              <Label>Ordem de apresentação</Label>
              <Input
                type="number"
                value={planForm.sortOrder}
                onChange={(e) => setPlanForm({ ...planForm, sortOrder: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Descrição/diferenças</Label>
              <Textarea
                rows={2}
                value={planForm.description}
                onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Valor (R$)</Label>
              <Input
                inputMode="decimal"
                value={planForm.price}
                onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}
                placeholder="59,90"
              />
            </div>
            <div className="space-y-1">
              <Label>Valor promocional (R$)</Label>
              <Input
                inputMode="decimal"
                value={planForm.promoPrice}
                onChange={(e) => setPlanForm({ ...planForm, promoPrice: e.target.value })}
                placeholder="Opcional"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Checkout externo (alternativa)</Label>
              <Input
                value={planForm.checkoutUrl}
                onChange={(e) => setPlanForm({ ...planForm, checkoutUrl: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <Switch
                checked={planForm.useCustomKey}
                onCheckedChange={(checked) => setPlanForm({ ...planForm, useCustomKey: checked })}
                aria-label="Usar chave PIX própria"
              />
              <Label>Usar chave PIX própria neste plano</Label>
            </div>
            {planForm.useCustomKey && (
              <>
                <div className="space-y-1">
                  <Label>Tipo de chave</Label>
                  <select
                    className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                    value={planForm.keyType}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, keyType: e.target.value as PixKeyType })
                    }
                  >
                    {PIX_KEY_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {PIX_KEY_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Chave PIX do plano</Label>
                  <Input
                    value={planForm.pixKey}
                    onChange={(e) => setPlanForm({ ...planForm, pixKey: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Beneficiário do plano</Label>
                  <Input
                    value={planForm.beneficiaryName}
                    onChange={(e) => setPlanForm({ ...planForm, beneficiaryName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Banco</Label>
                  <Input
                    value={planForm.bankName}
                    onChange={(e) => setPlanForm({ ...planForm, bankName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Cidade</Label>
                  <Input
                    value={planForm.city}
                    onChange={(e) => setPlanForm({ ...planForm, city: e.target.value })}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Instruções do plano</Label>
                  <Input
                    value={planForm.instructions}
                    onChange={(e) => setPlanForm({ ...planForm, instructions: e.target.value })}
                  />
                </div>
              </>
            )}
            <div className="flex items-center gap-2 sm:col-span-2">
              <Switch
                checked={planForm.isActive}
                onCheckedChange={(checked) => setPlanForm({ ...planForm, isActive: checked })}
                aria-label="Plano ativo"
              />
              <Label>Plano ativo</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanDialog(false)}>
              Cancelar
            </Button>
            <Button
              variant="brand"
              disabled={savePlan.isPending || !planForm.productId || !planForm.name.trim()}
              onClick={() => savePlan.mutate(planForm)}
            >
              {savePlan.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Salvar plano
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
