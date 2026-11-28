import { supabase } from "@/integrations/supabase/client";

export const MEDIA_BUCKET = "meell-media";
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function sanitizeFileName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);
}

export async function uploadUserMedia(params: {
  userId: string;
  folder: "mascot" | "products" | "knowledge" | "chat";
  file: File;
}): Promise<{ path: string; signedUrl: string; size: number; name: string }> {
  if (params.file.size > MAX_UPLOAD_BYTES) {
    throw new Error("O arquivo excede o limite máximo de 25 MB.");
  }

  const safeName = sanitizeFileName(params.file.name || "arquivo");
  const path = `${params.userId}/${params.folder}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, params.file, { upsert: false, contentType: params.file.type || undefined });

  if (uploadError) {
    throw new Error(`Falha ao enviar arquivo: ${uploadError.message}`);
  }

  const signedUrl = await getSignedMediaUrl(path);
  return { path, signedUrl, size: params.file.size, name: params.file.name };
}

export async function getSignedMediaUrl(path: string | null | undefined): Promise<string> {
  if (!path) return "";
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) {
    return "";
  }
  return data.signedUrl;
}

export async function deleteUserMedia(path: string | null | undefined): Promise<void> {
  if (!path) return;
  await supabase.storage.from(MEDIA_BUCKET).remove([path]);
}

export function formatBRL(value: number | string | null | undefined): string {
  const num = typeof value === "string" ? Number(value) : (value ?? 0);
  if (!Number.isFinite(num)) return "R$ 0,00";
  // Intl usa NBSP (U+00A0) como separador; normalizamos para espaço comum.
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
    .format(num)
    .replace(/\u00a0/g, " ");
}

export function formatTimeBR(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function formatDateTimeBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
