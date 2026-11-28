/**
 * OCR inteligente de comprovantes via AI Gateway (visão + saída estruturada).
 * Somente servidor: nenhuma credencial é enviada ao navegador.
 */
import { generateResponse, GatewayError, type ResponsesModels } from "@lovable.dev/ai-gateway";
import { parseReceiptExtraction, type ReceiptExtraction } from "./receipts";

interface AIOutputBlock {
  type?: string;
  content?: Array<{ type?: string; text?: string }>;
}

function extractResponseText(output: unknown): string {
  if (!Array.isArray(output)) return "";
  const parts: string[] = [];
  for (const item of output as AIOutputBlock[]) {
    if (item?.type === "message" && Array.isArray(item.content)) {
      for (const block of item.content) {
        if (block?.type === "output_text" && typeof block.text === "string") parts.push(block.text);
      }
    }
  }
  return parts.join("\n").trim();
}

export interface ReceiptAnalysisInput {
  base64: string;
  mimeType: string;
  fileName: string;
  expectedAmount: number;
  expectedBeneficiary: string;
  customerName: string;
}

export interface ReceiptAnalysisResult {
  extraction: ReceiptExtraction;
  raw: string;
  model: string;
}

const INSTRUCTIONS = `Você é o módulo de OCR da Meell IA. Leia o comprovante de pagamento PIX enviado e extraia APENAS dados que estejam realmente visíveis no documento. Nunca invente valores, nomes, datas ou códigos.

Campos:
- amount: valor transferido em reais, somente números com ponto decimal (ex.: 49.90). Use 0 se não conseguir ler.
- currency: sigla da moeda (BRL).
- paid_at: data/hora do pagamento em ISO 8601 com fuso, se possível; use "" se não houver.
- date_text: texto exibido no comprovante para data/hora.
- payer_name: nome completo de quem pagou.
- beneficiary_name: nome de quem recebeu.
- bank_name: instituição financeira exibida.
- transaction_id: ID da transação, txid ou E2E, se visível.
- auth_code: código de autenticação, se visível.
- confidence: número de 0 a 1 indicando o quanto a leitura é confiável.
- inconsistencies: lista curta de sinais de inconsistência (ex.: valor ilegível, nome divergente, documento recortado, baixa resolução).
- notes: observação objetiva sobre a qualidade da imagem/documento.

 Responda somente com o JSON solicitado.`;

/**
 * Analisa o arquivo com um modelo com visão. PDFs são enviados como arquivo;
 * se o provedor não aceitar, o chamador encaminha para análise humana.
 */
export async function analyzeReceiptWithAI(
  input: ReceiptAnalysisInput,
): Promise<ReceiptAnalysisResult> {
  const model = (process.env["RECEIPT_AI_MODEL"]?.trim() ||
    "openai/gpt-6-astra") as ResponsesModels;
  const isImage = input.mimeType.toLowerCase().startsWith("image/");
  const dataUrl = `data:${input.mimeType};base64,${input.base64}`;
  const content: Array<
    Record<string, unknown> & { type: "input_text" | "input_image" | "input_file" }
  > = [
    {
      type: "input_text",
      text: `Cliente: ${input.customerName}\nValor esperado: R$ ${input.expectedAmount.toFixed(2)}\nBeneficiário esperado: ${input.expectedBeneficiary}\nExtraia os dados do comprovante abaixo.`,
    },
    isImage
      ? { type: "input_image", image_url: dataUrl, detail: "high" }
      : {
          type: "input_file",
          file_data: dataUrl,
          filename: input.fileName || "comprovante.pdf",
        },
  ];

  try {
    const request = {
      model,
      instructions: INSTRUCTIONS,
      input: [{ role: "user", content }],
      text: {
        format: {
          type: "json_schema",
          name: "meell_pix_receipt_ocr",
          strict: true,
          schema: {
            type: "object",
            properties: {
              amount: { type: "number" },
              currency: { type: "string" },
              paid_at: { type: "string" },
              date_text: { type: "string" },
              payer_name: { type: "string" },
              beneficiary_name: { type: "string" },
              bank_name: { type: "string" },
              transaction_id: { type: "string" },
              auth_code: { type: "string" },
              confidence: { type: "number" },
              inconsistencies: { type: "array", items: { type: "string" } },
              notes: { type: "string" },
            },
            required: [
              "amount",
              "currency",
              "paid_at",
              "date_text",
              "payer_name",
              "beneficiary_name",
              "bank_name",
              "transaction_id",
              "auth_code",
              "confidence",
              "inconsistencies",
              "notes",
            ],
            additionalProperties: false,
          },
        },
      },
    } as unknown as Parameters<typeof generateResponse>[0];
    const response = await generateResponse(request);

    const raw = extractResponseText(response.output);
    return { extraction: parseReceiptExtraction(raw), raw, model };
  } catch (error) {
    if (error instanceof GatewayError) {
      throw new Error(`A IA não conseguiu ler o comprovante (${error.code}).`);
    }
    throw error;
  }
}
