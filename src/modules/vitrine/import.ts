import { VITRINE_STORE_BASE_URL } from "./config";

export interface VitrineProductSource {
  id: string;
  name: string;
  description?: string | null;
  price?: number | string | null;
  sale_price?: number | string | null;
  images?: string[] | null;
  price_options?: Array<{ label?: string | null; price?: number | string | null }> | null;
  product_type?: string | null;
  digital_instructions?: string | null;
  additional_info?: string | null;
  available?: boolean | null;
  position?: number | null;
  category_id?: string | null;
}

export interface VitrineImportProduct {
  name: string;
  description: string;
  benefits: string[];
  price: number;
  promo_price: number | null;
  target_audience: string;
  faqs: never[];
  checkout_url: string;
  presentation_url: string;
  demo_url: string;
  materials_url: string;
  complementary_notes: string;
  is_active: boolean;
  cover_image_url: string | null;
  cover_image_path: null;
  user_id: string;
}

export type VitrineInput = { kind: "slug"; value: string } | { kind: "code"; value: string };

const IDENTIFIER = /^[A-Za-z0-9_-]{1,100}$/;

function decode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** Accepts a full store URL, /c/slug, /s/short-code or a bare slug/short code. */
export function parseVitrineInput(input: string): VitrineInput | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let path = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      path = new URL(trimmed).pathname;
    } catch {
      return null;
    }
  }
  path = path.replace(/^\/+|\/+$/g, "");

  const match = path.match(/^(c|s)\/([^/?#]+)/i);
  const value = decode(match?.[2] ?? path);
  if (!value || !IDENTIFIER.test(value)) return null;
  const kind = match?.[1]?.toLowerCase() === "s" ? "code" : "slug";
  return { kind, value };
}

export function vitrineProductUrl(slug: string, productId: string): string {
  return `${VITRINE_STORE_BASE_URL}/c/${encodeURIComponent(slug)}?produto=${encodeURIComponent(productId)}`;
}

function toNumber(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function firstHttpsImage(images: unknown): string | null {
  if (!Array.isArray(images)) return null;
  const image = images.find(
    (item): item is string => typeof item === "string" && /^https:\/\//i.test(item),
  );
  return image ?? null;
}

function bulletBenefits(description: string): string[] {
  return description
    .split(/\r?\n/)
    .filter((line) => /^\s*[-*•‣▪◦]\s+\S/.test(line))
    .map((line) => line.replace(/^\s*[-*•‣▪◦]\s+/, "").trim())
    .filter((line, index, all) => line.length > 0 && all.indexOf(line) === index)
    .slice(0, 12);
}

/** Converts a Vitrine Criativa product into the Meell IA products row shape. */
export function mapVitrineProduct(
  source: VitrineProductSource,
  slug: string,
  userId: string,
): VitrineImportProduct {
  const description = (source.description ?? "").trim();
  const price = toNumber(source.price);
  const rawSale = toNumber(source.sale_price);
  const notes: string[] = [`Fonte: Vitrine Criativa (/c/${slug}).`];

  if (source.product_type) notes.push(`Tipo na vitrine: ${source.product_type}.`);
  if (source.digital_instructions?.trim()) {
    notes.push(`Instruções de entrega: ${source.digital_instructions.trim()}`);
  }
  if (source.additional_info?.trim()) {
    notes.push(`Informações adicionais: ${source.additional_info.trim()}`);
  }
  const options = (source.price_options ?? [])
    .map((option) => {
      const label = (option.label ?? "").trim();
      const optionPrice = toNumber(option.price);
      if (!label && !optionPrice) return "";
      return `Opção: ${label || "valor"}${optionPrice ? ` — R$ ${optionPrice.toFixed(2)}` : ""}`;
    })
    .filter(Boolean)
    .slice(0, 12);
  if (options.length) notes.push(...options);

  return {
    user_id: userId,
    name: source.name.trim(),
    description,
    benefits: bulletBenefits(description),
    price,
    promo_price: rawSale > 0 ? rawSale : null,
    target_audience: "",
    faqs: [],
    checkout_url: vitrineProductUrl(slug, source.id),
    presentation_url: "",
    demo_url: "",
    materials_url: "",
    complementary_notes: notes.join("\n"),
    is_active: source.available !== false,
    cover_image_url: firstHttpsImage(source.images),
    cover_image_path: null,
  };
}

/** Finds an already imported product by the checkout link generated for the Vitrine product. */
export function findImportedProductByUrl<T extends { checkout_url?: string | null }>(
  existing: T[],
  checkoutUrl: string,
): T | undefined {
  return existing.find((item) => item.checkout_url === checkoutUrl);
}
