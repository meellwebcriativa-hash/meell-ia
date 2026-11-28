import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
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
import { supabase } from "@/integrations/supabase/client";
import { deleteUserMedia, formatBytes, getSignedMediaUrl, uploadUserMedia } from "@/lib/storage";

export const Route = createFileRoute("/_authenticated/conhecimento")({
  head: () => ({
    meta: [
      { title: "Base de Conhecimento — Meell IA" },
      {
        name: "description",
        content: "Ensine a Meell IA com textos e arquivos reais da sua operação.",
      },
    ],
  }),
  component: KnowledgePage,
});

const CATEGORIES = ["negocio", "produto", "faq", "politica", "atendimento"] as const;
const TEXT_EXTENSIONS = /\.(txt|md|csv|json|html?)$/i;
const MAX_TEXT_READ_BYTES = 2 * 1024 * 1024;

interface KnowledgeForm {
  id?: string;
  title: string;
  category: string;
  content: string;
  file_path: string | null;
  file_name: string;
  file_size: number | null;
  source_type: string;
  is_active: boolean;
  external_url: string;
}

const EMPTY_FORM: KnowledgeForm = {
  title: "",
  category: "negocio",
  content: "",
  file_path: null,
  file_name: "",
  file_size: null,
  source_type: "texto",
  is_active: true,
  external_url: "",
};

function KnowledgePage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<KnowledgeForm | null>(null);
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fileUrl, setFileUrl] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["knowledge", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("knowledge_items")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return Promise.all(
        (data ?? []).map(async (row) => ({
          ...row,
          signedUrl: await getSignedMediaUrl(row.file_path),
        })),
      );
    },
  });

  function openEdit(item: (typeof items)[number]) {
    setForm({
      id: item.id,
      title: item.title,
      category: item.category,
      content: item.content,
      file_path: item.file_path,
      file_name: item.file_name ?? "",
      file_size: item.file_size,
      source_type: item.source_type,
      is_active: item.is_active,
      external_url: item.external_url ?? "",
    });
    setFileUrl(item.signedUrl);
  }

  async function handleFile(file: File | undefined) {
    if (!file || !form) return;
    setUploading(true);
    try {
      const uploaded = await uploadUserMedia({ userId: user.id, folder: "knowledge", file });
      let content = form.content;
      if (TEXT_EXTENSIONS.test(file.name) && file.size <= MAX_TEXT_READ_BYTES) {
        content = `${content ? `${content}\n\n` : ""}${await file.text()}`.slice(0, 20000);
      }
      setForm({
        ...form,
        file_path: uploaded.path,
        file_name: file.name,
        file_size: file.size,
        source_type: TEXT_EXTENSIONS.test(file.name) ? "arquivo_texto" : "arquivo",
        content,
      });
      setFileUrl(uploaded.signedUrl);
      if (!TEXT_EXTENSIONS.test(file.name)) {
        toast.info(
          "Arquivo anexado. Para PDF/DOCX, escreva um resumo no campo Conteúdo: a IA não lê esses formatos automaticamente.",
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao enviar arquivo.");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (!form) return;
    if (!form.title.trim()) {
      toast.error("Informe o título do item.");
      return;
    }
    if (!form.content.trim() && !form.file_path && !form.external_url.trim()) {
      toast.error("Adicione conteúdo, arquivo ou URL externa.");
      return;
    }
    if (form.external_url.trim()) {
      try {
        if (new URL(form.external_url).protocol !== "https:") throw new Error();
      } catch {
        toast.error("A URL externa deve começar com https://.");
        return;
      }
    }
    setSaving(true);
    try {
      const payload = {
        user_id: user.id,
        title: form.title.trim(),
        category: form.category,
        content: form.content.trim(),
        file_path: form.file_path,
        file_name: form.file_name || null,
        file_size: form.file_size,
        source_type: form.source_type,
        is_active: form.is_active,
        external_url: form.external_url.trim() || null,
      };
      const res = form.id
        ? await supabase
            .from("knowledge_items")
            .update(payload)
            .eq("id", form.id)
            .eq("user_id", user.id)
        : await supabase.from("knowledge_items").insert(payload);
      if (res.error) throw res.error;
      queryClient.invalidateQueries({ queryKey: ["knowledge", user.id] });
      setForm(null);
      toast.success("Item salvo na base de conhecimento.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    const item = items.find((i) => i.id === id);
    const { error } = await supabase
      .from("knowledge_items")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (item?.file_path) await deleteUserMedia(item.file_path);
    setDeleteId(null);
    queryClient.invalidateQueries({ queryKey: ["knowledge", user.id] });
    toast.success("Item removido.");
  }

  const filtered = items.filter((item) =>
    `${item.title} ${item.content} ${item.file_name ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Base de Conhecimento</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tudo que a Meell IA sabe sobre seu negócio vem daqui — nunca de informações inventadas.
          </p>
        </div>
        <Button
          variant="brand"
          onClick={() => {
            setForm({ ...EMPTY_FORM });
            setFileUrl("");
          }}
        >
          <Plus className="size-4" /> Novo item
        </Button>
      </div>

      <Input
        placeholder="Buscar na base de conhecimento..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-md"
      />

      {isLoading ? (
        <div className="meell-card h-40 animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="meell-card p-10 text-center">
          <p className="font-display font-semibold">Base vazia</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cadastre regras, políticas, FAQs e informações reais para a Meell IA responder com
            precisão.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <div key={item.id} className="meell-card space-y-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display font-bold">{item.title}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <Badge variant="secondary">{item.category}</Badge>
                    <span>{item.source_type}</span>
                    {item.file_name && (
                      <span>
                        · {item.file_name} ({formatBytes(item.file_size)})
                      </span>
                    )}
                  </div>
                </div>
                <Badge variant={item.is_active ? "default" : "secondary"}>
                  {item.is_active ? "Ativo" : "Inativo"}
                </Badge>
              </div>
              <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                {item.content || (item.signedUrl ? "Arquivo anexado à base." : "Item sem texto.")}
              </p>
              <div className="flex gap-2 border-t pt-3">
                <Button size="sm" variant="outline" onClick={() => openEdit(item)}>
                  <Pencil className="size-3.5" /> Editar
                </Button>
                {item.signedUrl && (
                  <Button size="sm" variant="ghost" asChild>
                    <a href={item.signedUrl} target="_blank" rel="noreferrer">
                      <FileText className="size-3.5" /> Abrir arquivo
                    </a>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-destructive"
                  onClick={() => setDeleteId(item.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={form !== null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar item" : "Novo item de conhecimento"}</DialogTitle>
            <DialogDescription>
              Textos e arquivos TXT/MD/CSV/JSON são usados diretamente no prompt da Meell IA.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Título *</Label>
                  <Input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Categoria</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Conteúdo usado pela IA</Label>
                <Textarea
                  rows={6}
                  value={form.content}
                  placeholder="Descreva regras, políticas, respostas e detalhes reais do seu negócio..."
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>URL externa (opcional, https)</Label>
                <Input
                  type="text"
                  value={form.external_url}
                  onChange={(e) => setForm({ ...form, external_url: e.target.value })}
                />
              </div>
              <div className="space-y-2 rounded-xl border p-3">
                <Label>Arquivo de apoio</Label>
                {form.file_name && (
                  <div className="flex items-center justify-between rounded-lg bg-secondary/50 p-2 text-xs">
                    <span>
                      {form.file_name} ({formatBytes(form.file_size)})
                    </span>
                    {fileUrl && (
                      <a
                        className="text-primary underline"
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir
                      </a>
                    )}
                  </div>
                )}
                <Input
                  id="kb-file"
                  type="file"
                  className="hidden"
                  onChange={(e) => void handleFile(e.target.files?.[0])}
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={uploading}
                  onClick={() => document.getElementById("kb-file")?.click()}
                >
                  {uploading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Upload className="size-4" />
                  )}
                  Enviar arquivo
                </Button>
                <p className="text-[11px] text-muted-foreground">
                  PDF, DOCX e planilhas ficam armazenados com segurança, mas não são lidos
                  automaticamente: resuma o conteúdo no campo acima.
                </p>
              </div>
              <div className="flex items-center justify-between rounded-xl border p-3">
                <Label>Item ativo</Label>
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
              {saving && <Loader2 className="size-4 animate-spin" />} Salvar item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remover item da base?</DialogTitle>
            <DialogDescription>
              A Meell IA deixará de usar este conteúdo nas respostas.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteId(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={() => deleteId && void remove(deleteId)}>
              Remover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
