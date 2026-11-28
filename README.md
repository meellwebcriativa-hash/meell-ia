# Meell IA — Meu Robô de Vendas

Plataforma SaaS de atendimento e vendas automatizadas pelo WhatsApp. A aplicação reúne uma central estilo WhatsApp Web, motor de IA humanizado com memória contextual, scripts sequenciais, catálogo/checkouts, base de conhecimento, automações/follow-ups, atendimento humano, dashboard e integração real com a WhatsApp Business Cloud API.

## Funcionalidades

- **Central de atendimento** (`/atendimento`): conversas reais, busca/filtros, anexos, áudio, links, indicador de digitação, contexto da cliente, handoff humano/IA, troca de script/produto e registro de venda.
- **Motor Meell IA**: prompt humanizado, resposta estruturada, catálogo e conhecimento reais, atualização de funil/interesse/produto e handoff quando necessário.
- **Scripts de 7 etapas** (`/scripts`): recepção → identificação → apresentação → benefícios → dúvidas → fechamento → checkout, com reordenação e preview.
- **Produtos** (`/produtos`): preço, promoção, benefícios, FAQs, URLs de checkout/apresentação/demo/materiais e mídia no Storage.
- **PIX e Cobranças** (`/pix`): **fechamento padrão da IA** — chave da loja, planos por produto (valor, checkout alternativo e chave própria por plano), cobranças com cartão visual na conversa e confirmação real por webhook/gateway ou pelo painel da lojista. O cliente recebe o cartão no chat e, quando o WhatsApp está conectado, também recebe texto + QR Code pelo WhatsApp real.
- **Base de conhecimento** (`/conhecimento`): texto, arquivos e URLs usados como contexto da IA.
- **Automações** (`/automacoes`): follow-ups reais com execução manual e endpoint de cron protegido.
- **WhatsApp** (`/whatsapp`): validação real do Phone Number ID na Graph API, status da conexão, copiar webhook/cron e eventos.
- **Configurações** (`/configuracoes`): dados da loja, mascote oficial/personalizada, provedor/modelo de IA, notificações e expediente.
- **Dashboard** (`/dashboard`): métricas derivadas de conversas e vendas persistidas.

## Requisitos

- Node.js 20+ e npm.
- Projeto Supabase com o schema em `drizzle/migrations/0000_create_meell_ia_schema.sql` aplicado.
- Schema do PIX em `docs/pix-schema.sql` aplicado no SQL Editor do Supabase (cria `pix_configs`, `product_plans`, `pix_charges`, RLS por lojista e Realtime). É idempotente e pode ser executado novamente sem duplicar nada.
- Bucket `meell-media` criado no Storage (usado por mascote, produtos, conhecimento e chat; também guarda o QR Code das cobranças PIX enviadas pelo WhatsApp).
- Gateway de IA já disponível no ambiente (`@lovable.dev/ai-gateway`, modelo padrão `openai/gpt-6-astra`).

## Configuração

Crie um `.env` na raiz (nunca commite este arquivo):

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICA
SUPABASE_SERVICE_ROLE_KEY=CHAVE_APENAS_NO_SERVIDOR
```

### WhatsApp Business Cloud API

As credenciais ficam **somente no servidor**; nunca são enviadas ao navegador nem gravadas no banco:

```env
WHATSAPP_ACCESS_TOKEN=token_permanente_do_meta
WHATSAPP_APP_SECRET=app_secret_meta
WHATSAPP_VERIFY_TOKEN=token_escolhido_para_verificacao
# opcional: WHATSAPP_API_VERSION=v21.0
```

Após configurar, use `/whatsapp` para validar o Phone Number ID. O lojista fica associado ao número pelo `service_key=whatsapp_cloud_api` em `integration_configs`.

- Webhook de verificação: `GET /api/public/whatsapp/webhook`
- Webhook de mensagens: `POST /api/public/whatsapp/webhook`
- Sem segredos, ambos respondem `503` com `configured:false` — não há simulação de integração.

### Follow-ups automáticos

```env
CRON_SECRET=segredo_usado_no_header_x-cron-secret
```

Agende `POST /api/public/followups/run` com o header `x-cron-secret`. Sem o segredo correto, nenhuma automação é executada. A tela `/automacoes` também tem execução manual autenticada.

### PIX (fechamento padrão)

1. Aplique `docs/pix-schema.sql` no SQL Editor do Supabase.
2. Em `/pix`, preencha tipo de chave, chave, beneficiário, banco, cidade e instruções; mantenha **Ativo**.
3. Cadastre produtos em `/produtos` e, se quiser opções de valor/chave diferentes, crie planos em `/pix`. Cada plano pode ter valor, promoção, checkout externo (alternativa) e chave PIX própria.
4. Ao conversar, a IA apresenta os planos e oferece o PIX **dentro da conversa** assim que identifica a intenção de fechamento. O botão manual “PIX” no composer de `/atendimento` faz o mesmo com um clique. O cartão mostra produto, plano, valor, beneficiário, chave, botão **Copiar chave PIX**, QR Code e Copia e Cola.

**Modo estático (padrão, sem gateway):** o sistema gera um BR Code PIX real com valor fixo, txid curto e CRC-16 válido — apto a qualquer app bancário. O QR Code do cartão é gerado localmente no navegador.

**Modo dinâmico (opcional, exige gateway real):**

```env
PIX_GATEWAY_URL=https://provedor.example.com/api
PIX_GATEWAY_TOKEN=token_do_provedor
PIX_GATEWAY_WEBHOOK_SECRET=segredo_hmac_do_webhook
# opcional: PIX_GATEWAY_PROVIDER=nome_do_provedor
```

O adaptador faz `POST {PIX_GATEWAY_URL}/charges` com `Authorization: Bearer …` e aceita as respostas `data.external_id`/`externalId`/`id`, `copy_paste`/`copyPaste`/`brcode`/`pix_code`, `qr_code`/`qrCode`/`qr_code_url`/`qr_image` e `expires_at`/`expiresAt`. Escolha **PIX dinâmico via gateway** em `/pix` somente após configurar essas variáveis no servidor; sem elas, a IA encaminha para a lojista em vez de inventar uma cobrança.

Webhook de confirmação: `POST /api/public/pix/webhook` (e `GET` para checar `configured`). O corpo aceito é `{ "external_id": "...", "status": "paid" }` (ou `data.external_id`/`data.status`, `payment_status`). Assinatura obrigatória em `x-pix-signature-256` (ou `x-hub-signature-256`), HMAC SHA-256 do corpo cru em hex ou base64, com o prefixo `sha256=` opcional. Status aceitos: `paid`/`approved`/`confirmed`/`pago`/`concluido`, `expired`/`vencido`, `refunded`/`reembolsado`, `cancelled`/`cancelado`, `pending`/`created`. Sem segredo configurado, o endpoint responde `503 configured:false` — nunca simula pagamento.

> **Importante:** dizer “paguei” ou enviar comprovante **nunca** marca uma cobrança como paga. Só o webhook assinado do gateway ou a confirmação manual em `/pix` atualiza o status. Quando confirmado, a conversa é fechada como venda, o valor é registrado e uma mensagem de status aparece no chat.

A tela `/pix` mostra o estado real do gateway (`configurado`/`não configurado`) e do webhook, sem expor segredos.

## Executar

```bash
npm install
npm run dev
```

Validação local:

```bash
npx tsc --noEmit
npm test
npm run lint
npm run build
```

## Publicar

O build usa TanStack Start + Nitro (preset Cloudflare Worker):

```bash
npm run build
cd .output
npx wrangler deploy
```

Configure as variáveis de ambiente acima também no provedor de deploy. O `SUPABASE_SERVICE_ROLE_KEY`, as chaves do WhatsApp e as variáveis `PIX_GATEWAY_*` devem existir apenas no ambiente do servidor. Nunca use `VITE_*` para segredos: o bundle é público.

## Segurança

- Webhook valida token de verificação e assinatura HMAC `x-hub-signature-256` antes de processar qualquer mensagem.
- Webhook do PIX valida HMAC `x-pix-signature-256` antes de atualizar qualquer cobrança; sem segredo, falha fechado (`503`).
- Fallback fail-closed: sem credenciais reais, a integração reporta `configured:false`.
- Nenhuma chave privada é exposta ao cliente ou persistida em tabelas do Supabase. Chaves PIX são dados públicos de recebimento cadastrados pelo lojista; tokens de gateway ficam só no servidor.
- As operações de WhatsApp, automações, configuração e cobranças PIX usam escopo por lojista (`user_id`) via RLS.
