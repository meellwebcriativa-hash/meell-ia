import { describe, expect, it } from "vitest";

import {
  findImportedProductByUrl,
  mapVitrineProduct,
  parseVitrineInput,
  vitrineProductUrl,
} from "@/modules/vitrine/import";

describe("importação da Vitrine Criativa", () => {
  it("aceita link completo, /c/slug, /s/código e slug puro", () => {
    expect(parseVitrineInput("https://vitrine.meellcriativa.workers.dev/c/meell-criativa")).toEqual(
      {
        kind: "slug",
        value: "meell-criativa",
      },
    );
    expect(parseVitrineInput("/c/loja-teste/")).toEqual({ kind: "slug", value: "loja-teste" });
    expect(parseVitrineInput("https://vitrine.meellcriativa.workers.dev/s/353da1")).toEqual({
      kind: "code",
      value: "353da1",
    });
    expect(parseVitrineInput("loja-teste")).toEqual({ kind: "slug", value: "loja-teste" });
    expect(parseVitrineInput("loja com espaço")).toBeNull();
  });

  it("converte produto da vitrine para o formato do catálogo da Meell IA", () => {
    const mapped = mapVitrineProduct(
      {
        id: "080dbf1f-f09b-4c5c-ab89-1eedae925158",
        name: "Kit Cute Vibe pré venda",
        description: "Um kit com muita coisa\n- Arquivo PDF\n- Wallpaper",
        price: 39.9,
        sale_price: 25.9,
        images: ["https://example.com/foto.jpg"],
        price_options: [{ label: "Básico", price: 25.9 }],
        product_type: "digital",
        digital_instructions: "Enviar o arquivo pelo WhatsApp",
        available: true,
      },
      "meell-criativa",
      "user-1",
    );

    expect(mapped.user_id).toBe("user-1");
    expect(mapped.price).toBe(39.9);
    expect(mapped.promo_price).toBe(25.9);
    expect(mapped.benefits).toEqual(["Arquivo PDF", "Wallpaper"]);
    expect(mapped.checkout_url).toBe(
      "https://vitrine.meellcriativa.workers.dev/c/meell-criativa?produto=080dbf1f-f09b-4c5c-ab89-1eedae925158",
    );
    expect(mapped.cover_image_url).toBe("https://example.com/foto.jpg");
    expect(mapped.cover_image_path).toBeNull();
    expect(mapped.is_active).toBe(true);
    expect(mapped.complementary_notes).toContain("Enviar o arquivo pelo WhatsApp");
    expect(mapped.complementary_notes).toContain("Opção: Básico — R$ 25.90");
  });

  it("marca produto indisponível como inativo e ignora preço promocional zerado", () => {
    const mapped = mapVitrineProduct(
      { id: "p1", name: "Esgotado", price: 10, sale_price: 0, available: false },
      "loja",
      "user-1",
    );
    expect(mapped.is_active).toBe(false);
    expect(mapped.promo_price).toBeNull();
  });

  it("reaproveita produto já importado pelo link de checkout", () => {
    const url = vitrineProductUrl("loja", "p1");
    const existing = [
      { id: "local-1", checkout_url: url },
      { id: "local-2", checkout_url: "" },
    ];
    expect(findImportedProductByUrl(existing, url)?.id).toBe("local-1");
    expect(findImportedProductByUrl(existing, vitrineProductUrl("loja", "p2"))).toBeUndefined();
  });
});
