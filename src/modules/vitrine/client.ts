import {
  VITRINE_PRODUCT_COLUMNS,
  VITRINE_SUPABASE_PUBLISHABLE_KEY,
  VITRINE_SUPABASE_URL,
} from "./config";
import {
  mapVitrineProduct,
  parseVitrineInput,
  type VitrineImportProduct,
  type VitrineProductSource,
} from "./import";

export interface VitrineCatalogRef {
  id: string;
  slug: string;
  storeName: string;
}

type RestRow = Record<string, unknown>;

async function getRows(path: string): Promise<RestRow[]> {
  const response = await fetch(`${VITRINE_SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      apikey: VITRINE_SUPABASE_PUBLISHABLE_KEY,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Não foi possível ler a Vitrine Criativa (${response.status}). ${detail.slice(0, 180)}`.trim(),
    );
  }
  return response.json();
}

function firstRow(rows: RestRow[]): RestRow | null {
  return rows[0] ?? null;
}

/** Resolves a store URL, /c/slug, /s/code or bare slug into the public Vitrine catalog. */
export async function resolveVitrineCatalog(input: string): Promise<VitrineCatalogRef> {
  const parsed = parseVitrineInput(input);
  if (!parsed) {
    throw new Error(
      "Informe o link da vitrine, o slug (/c/sua-loja) ou o código curto (/s/CODIGO).",
    );
  }

  let slug = parsed.value;
  if (parsed.kind === "code") {
    const link = firstRow(
      await getRows(
        `store_short_links_public?select=slug&short_code=eq.${encodeURIComponent(slug)}&limit=1`,
      ),
    );
    if (!link?.["slug"]) throw new Error("Esse link curto da Vitrine Criativa não foi encontrado.");
    slug = String(link["slug"]);
  }

  const catalog = firstRow(
    await getRows(
      `catalogs_public?select=id,slug,store_name&slug=eq.${encodeURIComponent(slug)}&limit=1`,
    ),
  );
  if (!catalog?.["id"]) throw new Error(`Nenhuma vitrine encontrada para o link “${slug}”.`);

  return {
    id: String(catalog["id"]),
    slug: String(catalog["slug"] ?? slug),
    storeName: String(catalog["store_name"] ?? slug),
  };
}

/** Reads every product exposed publicly by the Vitrine store and maps it to Meell IA. */
export async function fetchVitrineProducts(
  catalogId: string,
  slug: string,
  userId: string,
): Promise<VitrineImportProduct[]> {
  const rows = await getRows(
    `products?catalog_id=eq.${encodeURIComponent(catalogId)}&select=${VITRINE_PRODUCT_COLUMNS}&order=position.asc&order=created_at.asc&limit=1000`,
  );
  return rows.map((row) => mapVitrineProduct(row as unknown as VitrineProductSource, slug, userId));
}
