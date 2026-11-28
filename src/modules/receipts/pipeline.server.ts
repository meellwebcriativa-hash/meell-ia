/**
 * Pipeline privado do comprovante PIX enviado no chat da loja.
 * A leitura por IA é apoio: nunca aprova venda. Só o gateway financeiro ou
 * uma ação administrativa explícita pode confirmar o pagamento.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { analyzeReceiptWithAI } from "./analysis.server";
import {
  evaluateReceipt,
  isAcceptedReceiptMime,
  RECEIPT_STATUS_LABELS,
  receiptExtension,
  serializePixReceiptCard,
  sha256Hex,
  type ReceiptEvaluation,
  type ReceiptExtraction,
  type PixReceiptCardPayload,
} from "./receipts";
import { queryGatewayPixCharge } from "@/modules/pix/gateway.server";
import { updatePixChargeStatus } from "@/modules/pix/server";

type DbClient = SupabaseClient<Database>;
type PixCharge = Database["public"]["Tables"]["pix_charges"]["Row"];

export interface IncomingReceiptInput {
  userId: string;
  conversationId: string;
  messageId: string;
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
}

export interface ReceiptProcessingResult {
  processed: boolean;
  reason?: string;
  status?: string;
}

const REVIEW_MESSAGE =
  "Recebemos seu comprovante e ele está em verificação. Assim que a confirmação financeira for concluída, você receberá o resultado aqui. 💜";

function evaluationToJson(evaluation: ReceiptEvaluation | null): Json {
  return (evaluation ?? {}) as unknown as Json;
}

function extractionToJson(extraction: ReceiptExtraction | null): Json {
  return (extraction ?? {}) as unknown as Json;
}

async function notifyOwner(
  supabase: DbClient,
  userId: string,
  receiptId: string,
  charge: PixCharge,
  title: string,
  body: string,
  status: string,
) {
  await supabase.from("sale_notifications").insert({
    user_id: userId,
    kind: "payment_receipt",
    title,
    body,
    payload: {
      receiptId,
      chargeId: charge.id,
      conversationId: charge.conversation_id,
      status,
      amount: Number(charge.amount),
    },
  });
}

async function persistStatusMessage(
  supabase: DbClient,
  input: IncomingReceiptInput,
  payload: PixReceiptCardPayload,
) {
  const content = serializePixReceiptCard(payload);
  const existing = await supabase
    .from("messages")
    .select("id")
    .eq("conversation_id", input.conversationId)
    .eq("user_id", input.userId)
    .eq("media_type", "pix_receipt")
    .eq("content", content)
    .limit(1)
    .maybeSingle();
  if (!existing.data) {
    await supabase.from("messages").insert({
      conversation_id: input.conversationId,
      user_id: input.userId,
      sender_type: "ai",
      content,
      media_type: "pix_receipt",
      delivery_status: "delivered",
    });
  }
}

/** Chamado quando chega imagem/PDF no chat e existe cobrança PIX pendente. */
export async function processIncomingReceipt(
  supabase: DbClient,
  input: IncomingReceiptInput,
): Promise<ReceiptProcessingResult> {
  const { data: charge } = await supabase
    .from("pix_charges")
    .select("*")
    .eq("conversation_id", input.conversationId)
    .eq("user_id", input.userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!charge) return { processed: false, reason: "Nenhuma cobrança PIX pendente." };

  if (!isAcceptedReceiptMime(input.mimeType)) {
    return { processed: false, reason: "Formato de arquivo não aceito como comprovante." };
  }

  const sha256 = await sha256Hex(input.bytes);
  const { data: duplicate } = await supabase
    .from("payment_receipts")
    .select("id")
    .eq("user_id", input.userId)
    .eq("sha256", sha256)
    .maybeSingle();
  if (duplicate) {
    await persistStatusMessage(supabase, input, {
      kind: "pix_receipt",
      receiptId: duplicate.id,
      status: "rejected",
      label: RECEIPT_STATUS_LABELS.rejected,
      fileName: input.fileName,
      amount: Number(charge.amount),
      transactionId: "",
      evaluation: null,
      extraction: null,
      message: "Este comprovante já foi enviado. Envie um comprovante diferente, por favor.",
    });
    return { processed: true, status: "rejected", reason: "Arquivo duplicado." };
  }

  const extension = receiptExtension(input.mimeType, input.fileName);
  const storagePath = `${input.userId}/receipts/${input.conversationId}/${sha256.slice(0, 16)}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from("meell-media")
    .upload(storagePath, input.bytes, {
      contentType: input.mimeType,
      upsert: false,
    });
  if (uploadError) {
    return { processed: false, reason: `Falha ao guardar comprovante: ${uploadError.message}` };
  }

  const { data: receipt, error: receiptError } = await supabase
    .from("payment_receipts")
    .insert({
      user_id: input.userId,
      conversation_id: input.conversationId,
      charge_id: charge.id,
      message_id: input.messageId,
      storage_path: storagePath,
      file_name: input.fileName,
      mime_type: input.mimeType,
      file_size: input.bytes.byteLength,
      sha256,
      status: "analyzing",
    })
    .select("id")
    .single();
  if (receiptError || !receipt) {
    return { processed: false, reason: receiptError?.message ?? "Falha ao registrar comprovante." };
  }

  await supabase
    .from("messages")
    .update({ media_path: storagePath, media_name: input.fileName })
    .eq("id", input.messageId)
    .eq("user_id", input.userId);

  let extraction: ReceiptExtraction | null = null;
  let evaluation: ReceiptEvaluation | null = null;
  try {
    const base64 = Buffer.from(input.bytes).toString("base64");
    const analysis = await analyzeReceiptWithAI({
      base64,
      mimeType: input.mimeType,
      fileName: input.fileName,
      expectedAmount: Number(charge.amount),
      expectedBeneficiary: charge.beneficiary_name,
      customerName: charge.customer_name,
    });
    extraction = analysis.extraction;
    let duplicateTransaction = false;
    let duplicateOf: string | null = null;
    if (extraction?.transaction_id) {
      const { data: reused } = await supabase
        .from("payment_receipts")
        .select("id")
        .eq("user_id", input.userId)
        .eq("extraction->>transaction_id", extraction.transaction_id)
        .neq("id", receipt.id)
        .limit(1)
        .maybeSingle();
      duplicateTransaction = Boolean(reused);
      duplicateOf = reused?.id ?? null;
    }
    evaluation = evaluateReceipt(extraction, {
      amount: Number(charge.amount),
      beneficiaryName: charge.beneficiary_name,
      chargeStatus: charge.status,
      duplicateFile: false,
      duplicateTransaction,
    });
    if (extraction && evaluation) {
      await supabase
        .from("payment_receipts")
        .update({
          extraction: extractionToJson(extraction),
          evaluation: evaluationToJson(evaluation),
          ...(duplicateOf ? { duplicate_of: duplicateOf } : {}),
        })
        .eq("id", receipt.id)
        .eq("user_id", input.userId);
    }
  } catch (error) {
    await supabase
      .from("payment_receipts")
      .update({
        status: "awaiting_human_review",
        decision_reason:
          error instanceof Error ? error.message : "Falha na leitura do comprovante.",
      })
      .eq("id", receipt.id)
      .eq("user_id", input.userId);
    await notifyOwner(
      supabase,
      input.userId,
      receipt.id,
      charge,
      "🧾 Comprovante aguardando análise humana",
      "A IA não conseguiu ler o comprovante com segurança.",
      "awaiting_human_review",
    );
    await persistStatusMessage(supabase, input, {
      kind: "pix_receipt",
      receiptId: receipt.id,
      status: "awaiting_human_review",
      label: RECEIPT_STATUS_LABELS.awaiting_human_review,
      fileName: input.fileName,
      amount: Number(charge.amount),
      transactionId: "",
      evaluation: null,
      extraction: null,
      message: REVIEW_MESSAGE,
      storagePath,
    });
    return { processed: true, status: "awaiting_human_review" };
  }

  if (charge.external_id) {
    try {
      const verification = await queryGatewayPixCharge(charge.external_id);
      if (verification.configured && verification.paid) {
        await supabase
          .from("payment_receipts")
          .update({
            status: "confirmed",
            financial_status: "paid",
            financial_reference: verification.reference,
            decision_reason: "Pagamento confirmado pelo gateway financeiro.",
          })
          .eq("id", receipt.id)
          .eq("user_id", input.userId);
        await updatePixChargeStatus(supabase, {
          chargeId: charge.id,
          userId: input.userId,
          status: "paid",
          source: "gateway",
          externalId: verification.reference,
        });
        return { processed: true, status: "confirmed" };
      }
    } catch (error) {
      await supabase.from("payment_audit_logs").insert({
        user_id: input.userId,
        entity_type: "payment_receipt",
        entity_id: receipt.id,
        action: "gateway_check_failed",
        actor: "system",
        details: { message: error instanceof Error ? error.message : "Falha desconhecida." },
      });
    }
  }

  const recommendation = evaluation?.recommendation ?? "review";
  const status =
    recommendation === "reject"
      ? "rejected"
      : recommendation === "review"
        ? "awaiting_human_review"
        : "awaiting_financial_confirmation";
  const decisionReason = evaluation?.reasons.join(" ") ?? "";
  await supabase
    .from("payment_receipts")
    .update({
      status,
      decision_reason: decisionReason,
      financial_status: verificationStatus(status),
    })
    .eq("id", receipt.id)
    .eq("user_id", input.userId);

  await notifyOwner(
    supabase,
    input.userId,
    receipt.id,
    charge,
    recommendation === "reject"
      ? "⚠️ Comprovante com inconsistência"
      : recommendation === "review"
        ? "🧾 Comprovante aguardando análise humana"
        : "💜 Comprovante recebido — aguardando confirmação financeira",
    `${charge.customer_name} • R$ ${Number(charge.amount).toFixed(2)}. ${decisionReason}`.trim(),
    status,
  );

  const message =
    recommendation === "reject"
      ? "Não conseguimos validar este comprovante. Confira os dados e envie novamente ou aguarde nossa análise. 💜"
      : REVIEW_MESSAGE;

  await persistStatusMessage(supabase, input, {
    kind: "pix_receipt",
    receiptId: receipt.id,
    status,
    label: RECEIPT_STATUS_LABELS[status],
    fileName: input.fileName,
    amount: extraction?.amount ?? null,
    transactionId: extraction?.transaction_id ?? "",
    evaluation,
    extraction,
    message,
    storagePath,
  });

  await supabase.from("payment_audit_logs").insert({
    user_id: input.userId,
    entity_type: "payment_receipt",
    entity_id: receipt.id,
    action: status,
    actor: "ocr",
    details: { recommendation, reasons: evaluation?.reasons ?? [], sha256 },
  });

  return { processed: true, status, reason: decisionReason };
}

function verificationStatus(status: string): string {
  if (status === "awaiting_financial_confirmation") return "pending";
  if (status === "confirmed") return "paid";
  if (status === "rejected") return "rejected";
  return "manual_review";
}
