import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ExternalLink,
  ImagePlus,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { deleteUserMedia, formatBRL, getSignedMediaUrl, uploadUserMedia } from "@/lib/storage";
import type { ProductFaq } from "@/modules/ai/types";
import { fetchVitrineProducts, resolveVitrineCatalog } from "@/modules/vitrine/client";
import { findImportedProductByUrl } from "@/modules/vitrine/import";

export const Route = createFileRoute("/_authenticated/produtos")({
  head: () => ({
    meta: [
      { title: "Catálogo de Produtos — Meell IA" },
      { name: "description", content: "Cadastre produtos, benefícios, FAQs e links de checkout." },
    ],
  }),
  component: ProductsPage,
});

interface ProductForm {
  id?: string;
  name: string;
  description: string;
  benefitsText: string;
  priceText: string;
  promoText: string;
  target_audience: string;
  faqs: ProductFaq[];
  checkout_url: string;
  presentation_url: string;
  demo_url: string;
  materials_url: string;
  complementary_notes: string;
  is_active: boolean;
  cover_image_path: string | null;
  cover_image_url?: string | null;
}

const EMPTY_FORM: ProductForm = {
  name: "",
  description: "",
  benefitsText: "",
  priceText: "0",
  promoText: "",
  target_audience: "",
  faqs: [],
  checkout_url: "",
  presentation_url: "",
  demo_url: "",
  materials_url: "",
  complementary_notes: "",
  is_active: true,
  cover_image_path: null,
  cover_image_url: null,
};

function parseNumber(text: string): number {
  const value = Number(text.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function isValidOptionalUrl(value: string): boolean {
  if (!value.trim()) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function ProductsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ProductForm | null>(null);
  const [coverUrl, setCoverUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [vitrineInput, setVitrineInput] = useState("");
  const [importing, setImporting] = useState(false);
  const [linkedVitrine, setLinkedVitrine] = useState<{ slug: string; storeName: string } | null>(
    () => {
      const slug = user.user_metadata?.vitrine_slug;
      if (typeof slug !== "string" || !slug) return null;
      const storeName = user.user_metadata?.vitrine_store_name;
      return { slug, storeName: typeof storeName === "string" ? storeName : slug };
    },
  );

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["products", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = data ?? [];
      return Promise.all(
        rows.map(async (row) => ({
          ...row,
          coverUrl: row.cover_image_path
            ? await getSignedMediaUrl(row.cover_image_path)
            : (row.cover_image_url ?? ""),
        })),
      );
    },
  });

  useEffect(() => {
    if (!form?.cover_image_path) {
      setCoverUrl(form?.cover_image_url ?? "");
      return;
    }
    let active = true;
    getSignedMediaUrl(form.cover_image_path).then((url) => {
      if (active) setCoverUrl(url);
    });
    return () => {
      active = false;
    };
  }, [form?.cover_image_path, form?.cover_image_url]);

  function openNew() {
    setForm({ ...EMPTY_FORM, faqs: [] });
  }

  async function importFromVitrine() {
    const raw = linkedVitrine?.slug ?? vitrineInput;
    if (!raw.trim()) {
      toast.error("Informe o link da sua vitrine para importar os produtos.");
      return;
    }
    setImporting(true);
    try {
      const catalog = await resolveVitrineCatalog(raw);
      const items = await fetchVitrineProducts(catalog.id, catalog.slug, user.id);
      if (items.length === 0) {
        throw new Error("Nenhum produto foi encontrado nessa vitrine.");
      }

      const { data: existing, error: readError } = await supabase
        .from("products")
        .select("id,checkout_url")
        .eq("user_id", user.id);
      if (readError) throw readError;

      const known = (existing ?? []) as Array<{ id: string; checkout_url: string }>;
      let created = 0;
      let updated = 0;
      for (const item of items) {
        const match = findImportedProductByUrl(known, item.checkout_url);
        const result = match
          ? await supabase.from("products").update(item).eq("id", match.id).eq("user_id", user.id)
          : await supabase.from("products").insert(item);
        if (result.error) throw result.error;
        if (match) updated += 1;
        else created += 1;
      }

      if (!linkedVitrine || linkedVitrine.slug !== catalog.slug) {
        const { error: linkError } = await supabase.auth.updateUser({
          data: { vitrine_slug: catalog.slug, vitrine_store_name: catalog.storeName },
        });
        if (linkError) throw linkError;
        setLinkedVitrine({ slug: catalog.slug, storeName: catalog.storeName });
      }

      setVitrineInput("");
      queryClient.invalidateQueries({ queryKey: ["products", user.id] });
      toast.success(
        `${created} produto(s) importado(s) e ${updated} atualizado(s) da Vitrine Criativa.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível importar os produtos.");
    } finally {
      setImporting(false);
    }
  }

  async function unlinkVitrine() {
    const { error } = await supabase.auth.updateUser({
      data: { vitrine_slug: null, vitrine_store_name: null },
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    setLinkedVitrine(null);
    toast.success("Vitrine desvinculada. Os produtos importados foram mantidos.");
  }

  function openEdit(product: (typeof products)[number]) {
    setForm({
      id: product.id,
      name: product.name,
      description: product.description,
      benefitsText: (product.benefits ?? []).join("\n"),
      priceText: String(product.price ?? 0),
      promoText: product.promo_price != null ? String(product.promo_price) : "",
      target_audience: product.target_audience,
      faqs: Array.isArray(product.faqs) ? (product.faqs as unknown as ProductFaq[]) : [],
      checkout_url: product.checkout_url,
      presentation_url: product.presentation_url,
      demo_url: product.demo_url,
      materials_url: product.materials_url,
      complementary_notes: product.complementary_notes,
      is_active: product.is_active,
      cover_image_path: product.cover_image_path,
      cover_image_url: product.cover_image_url,
    });
  }

  async function handleCover(file: File | undefined) {
    if (!file || !form) return;
    setUploading(true);
    try {
      const uploaded = await uploadUserMedia({ userId: user.id, folder: "products", file });
      setForm((prev) => (prev ? { ...prev, cover_image_path: uploaded.path } : prev));
      setCoverUrl(uploaded.signedUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao enviar imagem.");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (!form) return;
    const links = [form.checkout_url, form.presentation_url, form.demo_url, form.materials_url];
    if (!form.name.trim()) {
      toast.error("Informe o nome do produto.");
      return;
    }
    if (links.some((link) => !isValidOptionalUrl(link))) {
      toast.error("Links devem começar com https:// (ou ficar em branco).");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        user_id: user.id,
        name: form.name.trim(),
        description: form.description.trim(),
        benefits: form.benefitsText
          .split("\n")
          .map((b) => b.trim())
          .filter(Boolean),
        price: parseNumber(form.priceText),
        promo_price: form.promoText.trim() ? parseNumber(form.promoText) : null,
        target_audience: form.target_audience.trim(),
        faqs: form.faqs.filter((f) => f.question.trim() && f.answer.trim()) as unknown as never,
        checkout_url: form.checkout_url.trim(),
        presentation_url: form.presentation_url.trim(),
        demo_url: form.demo_url.trim(),
        materials_url: form.materials_url.trim(),
        complementary_notes: form.complementary_notes.trim(),
        is_active: form.is_active,
        cover_image_path: form.cover_image_path,
      };
      const res = form.id
        ? await supabase.from("products").update(payload).eq("id", form.id).eq("user_id", user.id)
        : await supabase.from("products").insert(payload);
      if (res.error) throw res.error;
      queryClient.invalidateQueries({ queryKey: ["products", user.id] });
      setForm(null);
      toast.success("Produto salvo com sucesso.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar produto.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    const product = products.find((p) => p.id === id);
    const { error } = await supabase.from("products").delete().eq("id", id).eq("user_id", user.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (product?.cover_image_path) await deleteUserMedia(product.cover_image_path);
    setDeletingId(null);
    queryClient.invalidateQueries({ queryKey: ["products", user.id] });
    toast.success("Produto excluído.");
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Catálogo de Produtos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cada produto alimenta a Meell IA com preço real, benefícios, FAQs e link de checkout
            próprio.
          </p>
        </div>
        <Button variant="brand" onClick={openNew}>
          <Plus className="size-4" /> Novo produto
        </Button>
      </div>

      <section className="meell-card space-y-3 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <Link2 className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-semibold">Vincular Vitrine Criativa</h2>
              {linkedVitrine && <Badge variant="secondary">Vinculada</Badge>}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Cole o link da sua loja na Vitrine Criativa para puxar todos os produtos
              automaticamente para a Meell IA. Produtos já importados são atualizados.
            </p>
          </div>
        </div>

        {linkedVitrine ? (
          <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 text-sm">
              <span className="font-medium">{linkedVitrine.storeName}</span>
              <span className="ml-2 text-muted-foreground">/c/{linkedVitrine.slug}</span>
            </div>
            <Button variant="outline" size="sm" asChild>
              <a
                href={`https://vitrine.meellcriativa.workers.dev/c/${encodeURIComponent(linkedVitrine.slug)}`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="size-3.5" /> Abrir vitrine
              </a>
            </Button>
            <Button
              variant="brand"
              size="sm"
              disabled={importing}
              onClick={() => void importFromVitrine()}
            >
              {importing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              Atualizar produtos
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={importing}
              onClick={() => void unlinkVitrine()}
            >
              <Unlink className="size-3.5" /> Desvincular
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row">
            <Input
              value={vitrineInput}
              onChange={(e) => setVitrineInput(e.target.value)}
              placeholder="https://vitrine.meellcriativa.workers.dev/c/sua-loja"
              aria-label="Link da Vitrine Criativa"
            />
            <Button
              variant="brand"
              disabled={importing}
              onClick={() => void importFromVitrine()}
              className="shrink-0"
            >
              {importing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Link2 className="size-4" />
              )}
              Vincular e importar
            </Button>
          </div>
        )}
      </section>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="meell-card h-48 animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="meell-card p-10 text-center">
          <p className="font-display font-semibold">Nenhum produto cadastrado</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cadastre o primeiro produto para que a Meell IA possa apresentá-lo com dados reais.
          </p>
          <Button variant="brand" className="mt-4" onClick={openNew}>
            Cadastrar produto
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <div key={product.id} className="meell-card overflow-hidden">
              <div className="flex h-40 items-center justify-center bg-secondary/40">
                {product.coverUrl ? (
                  <img
                    src={product.coverUrl}
                    alt={product.name}
                    className="size-full object-cover"
                  />
                ) : (
                  <ImagePlus className="size-8 text-muted-foreground/50" />
                )}
              </div>
              <div className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display font-bold">{product.name}</h2>
                  <Badge variant={product.is_active ? "default" : "secondary"}>
                    {product.is_active ? "Ativo" : "Inativo"}
                  </Badge>
                </div>
                <p className="line-clamp-2 text-xs text-muted-foreground">{product.description}</p>
                <p className="font-display font-bold text-primary">
                  {formatBRL(product.promo_price ?? product.price)}
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => openEdit(product)}
                  >
                    <Pencil className="size-3.5" /> Editar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDeletingId(product.id)}>
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={form !== null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar produto" : "Novo produto"}</DialogTitle>
            <DialogDescription>
              As informações cadastradas são a fonte exclusiva usada pela Meell IA nas vendas.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Nome *</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Preço (R$)</Label>
                  <Input
                    inputMode="decimal"
                    value={form.priceText}
                    onChange={(e) => setForm({ ...form, priceText: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Preço promocional (R$)</Label>
                  <Input
                    inputMode="decimal"
                    placeholder="Opcional"
                    value={form.promoText}
                    onChange={(e) => setForm({ ...form, promoText: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Descrição</Label>
                <Textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Benefícios (um por linha)</Label>
                <Textarea
                  rows={3}
                  value={form.benefitsText}
                  onChange={(e) => setForm({ ...form, benefitsText: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Público-alvo</Label>
                <Input
                  value={form.target_audience}
                  onChange={(e) => setForm({ ...form, target_audience: e.target.value })}
                />
              </div>

              <div className="space-y-2 rounded-xl border p-3">
                <div className="flex items-center justify-between">
                  <Label>Perguntas frequentes (FAQs)</Label>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setForm({ ...form, faqs: [...form.faqs, { question: "", answer: "" }] })
                    }
                  >
                    <Plus className="size-3.5" /> Adicionar
                  </Button>
                </div>
                {form.faqs.map((faq, index) => (
                  <div key={index} className="space-y-2 rounded-lg bg-secondary/40 p-2">
                    <Input
                      placeholder="Pergunta"
                      value={faq.question}
                      onChange={(e) => {
                        const faqs = [...form.faqs];
                        faqs[index] = { ...faq, question: e.target.value };
                        setForm({ ...form, faqs });
                      }}
                    />
                    <Textarea
                      rows={2}
                      placeholder="Resposta"
                      value={faq.answer}
                      onChange={(e) => {
                        const faqs = [...form.faqs];
                        faqs[index] = { ...faq, answer: e.target.value };
                        setForm({ ...form, faqs });
                      }}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setForm({ ...form, faqs: form.faqs.filter((_, i) => i !== index) })
                      }
                    >
                      Remover
                    </Button>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["checkout_url", "Link do checkout"],
                    ["presentation_url", "Link de apresentação"],
                    ["demo_url", "Link de demonstração"],
                    ["materials_url", "Link de materiais"],
                  ] as const
                ).map(([key, label]) => (
                  <div className="space-y-1.5" key={key}>
                    <Label>{label}</Label>
                    <Input
                      type="text"
                      placeholder="https://..."
                      value={form[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                <Label>Observações complementares</Label>
                <Textarea
                  rows={2}
                  value={form.complementary_notes}
                  onChange={(e) => setForm({ ...form, complementary_notes: e.target.value })}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border p-3">
                <div>
                  <Label>Capa do produto</Label>
                  {coverUrl && (
                    <img src={coverUrl} alt="Capa" className="mt-2 h-20 rounded-lg object-cover" />
                  )}
                </div>
                <div className="space-y-2">
                  <Input
                    id="product-cover"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleCover(e.target.files?.[0])}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={uploading}
                    onClick={() => document.getElementById("product-cover")?.click()}
                  >
                    {uploading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ImagePlus className="size-4" />
                    )}
                    Enviar imagem
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border p-3">
                <Label>Produto ativo</Label>
                <Switch
                  checked={form.is_active}
                  onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>
              Cancelar
            </Button>
            <Button variant="brand" disabled={saving || uploading} onClick={() => void save()}>
              {saving && <Loader2 className="size-4 animate-spin" />} Salvar produto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deletingId !== null} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir produto?</AlertDialogTitle>
            <AlertDialogDescription>
              O produto será removido do catálogo usado pela Meell IA. Esta ação não pode ser
              desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deletingId && void remove(deletingId)}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
