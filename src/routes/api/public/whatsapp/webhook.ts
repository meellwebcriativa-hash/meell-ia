import { createFileRoute } from "@tanstack/react-router";

/**
 * Contrato preparado para recebimento de webhooks oficiais do WhatsApp Business Platform
 * (ou ponte compatível implementada via OpenCode).
 *
 * Mantém status 501 até que o conector real / assinatura de webhook esteja configurado no servidor,
 * garantindo que nenhuma integração não configurada seja reportada como funcional.
 */
export const Route = createFileRoute("/api/public/whatsapp/webhook")({
  server: {
    handlers: {
      GET: async () => {
        return Response.json(
          {
            service: "meell-ia-whatsapp-webhook",
            configured: false,
            message:
              "Endpoint preparado para verificação do WhatsApp Business Platform. Configure a integração no backend antes de ativar.",
          },
          { status: 501 },
        );
      },
      POST: async () => {
        return Response.json(
          {
            service: "meell-ia-whatsapp-webhook",
            configured: false,
            message:
              "Webhook recebido na estrutura contratual da Meell IA, porém o serviço real de WhatsApp ainda não foi ativado no backend.",
          },
          { status: 501 },
        );
      },
    },
  },
});