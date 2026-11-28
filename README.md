# Meell IA — Meu Robô de Vendas

Plataforma SaaS de atendimento e vendas com IA. A aplicação reúne central de atendimento, chat público para anúncios, motor humanizado com memória contextual, scripts sequenciais, catálogo/checkouts, base de conhecimento, automações/follow-ups, atendimento humano, dashboard e PIX real.

## Funcionalidades

- **Central de atendimento** (`/atendimento`): conversas reais, busca/filtros, anexos, áudio, links, indicador de digitação, contexto da cliente, handoff humano/IA, troca de script/produto e registro de venda.
- **Motor Meell IA**: prompt humanizado, resposta estruturada, catálogo e conhecimento reais, atualização de funil/interesse/produto e handoff quando necessário.
- **Scripts de 7 etapas** (`/scripts`): recepção → identificação → apresentação → benefícios → dúvidas → fechamento → checkout, com reordenação e preview.
- **Produtos** (`/produtos`): preço, promoção, benefícios, FAQs, URLs de checkout/apresentação/demo/materiais e mídia no Storage.
- **PIX e Cobranças** (`/pix`): **fechamento padrão da IA** — chave da loja, planos por produto (valor, checkout alternativo e chave própria por plano), cobranças com cartão visual na conversa e confirmação real por webhook/gateway ou pelo painel da lojista. O cliente recebe o cartão com chave, valor e QR Code diretamente na conversa.
- **Comprovantes PIX**: imagem/PDF enviada no chat é guardada de forma privada, lida por IA (valor, data, pagador, beneficiário, banco, ID da transação e código de autenticação), comparada à cobrança e checada por hash e ID duplicados. O card no chat mostra o estado (`Aguardando comprovante`, `Comprovante recebido`, `Em análise`, `Aguardando confirmação financeira`, `Pagamento confirmado`, `Pagamento recusado`, `Aguardando análise humana`). A leitura **nunca** aprova a venda.
- **Vendas Confirmadas** (`/vendas`): só pagamentos confirmados pelo gateway/webhook ou pela lojista entram. Totais, faturamento, vendas por produto/plano, cadastro pendente/realizado, comprovantes pendentes, pagamentos em análise e filtros por período/produto/campanha. Cada venda permite copiar dados, salvar e-mail/URL da cliente, abrir a conversa, abrir o comprovante privado e enviar convite seguro para a cliente definir a própria senha (sem senha em texto aberto).
- **Central de notificações**: badge e toast `💰 VENDA REALIZADA!` com cliente, compra, origem, cadastro, abrir conversa/comprovante e histórico de vendas. Som curto configurável em `/configuracoes` (ligar/desligar, volume e teste), tocado apenas em venda confirmada, sem repetição e respeitando a permissão de áudio do navegador.
- **Base de conhecimento** (`/conhecimento`): texto, arquivos e URLs usados como contexto da IA.
- **Automações** (`/automacoes`): follow-ups reais com execução manual e endpoint de cron protegido.
- **Chat público** (`/link-do-chat`): gere, copie e revogue o link divulgado nos anúncios; cada clique cria uma conversa nova que aparece na central. A página pública é `/chat/<token>`.
- **Configurações** (`/configuracoes`): dados da loja, mascote oficial/personalizada, provedor/modelo de IA, notificações e expediente.
- **Dashboard** (`/dashboard`): métricas derivadas de conversas e vendas persistidas.

## Requisitos

- Node.js 20+ e npm.
- Projeto Supabase com o schema em `drizzle/migrations/0000_create_meell_ia_schema.sql` aplicado.
- Schema do PIX em `docs/pix-schema.sql` aplicado no SQL Editor do Supabase (cria `pix_configs`, `product_plans`, `pix_charges`, RLS por lojista e Realtime). É idempotente e pode ser executado novamente sem duplicar nada.
- Schema de comprovantes/vendas em `docs/receipts-sales-schema.sql` aplicado no SQL Editor (cria `payment_receipts`, `sales`, `sale_notifications`, `access_invites`, `payment_audit_logs`, colunas complementares, RLS por lojista e Realtime). Também idempotente. Sem ele, o módulo não persiste comprovantes nem vendas.
- Schema do chat público em `docs/public-chat-schema.sql` aplicado no SQL Editor (cria `public_chat_links`, colunas de campanha em `conversations`, RLS por lojista e RPC de contagem). Sem ele, “Gerar link” falha.
- Bucket `meell-media` criado no Storage (usado por mascote, produtos, conhecimento, chat e comprovantes PIX).
- Gateway de IA já disponível no ambiente (`@lovable.dev/ai-gateway`, modelo padrão `openai/gpt-6-astra`).

## Configuração

Crie um `.env` na raiz (nunca commite este arquivo):

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICA
SUPABASE_SERVICE_ROLE_KEY=CHAVE_APENAS_NO_SERVIDOR
```

### Chat público para anúncios

1. Aplique `docs/public-chat-schema.sql` no SQL Editor.
2. Em `/link-do-chat`, gere o link e copie o endereço completo.
3. Cole o link como destino do anúncio no Meta (ou na bio do perfil).

O visitante abre `/chat/<token>`, recebe um cookie de sessão assinado e fala com a Meell IA no navegador. Cada clique em um link válido cria uma conversa `web_chat` nova; campanha, anúncio, origem e UTMs são registrados na conversa. O token tem 256 bits e só o hash fica no banco. Opcionalmente, defina no servidor:

```env
PUBLIC_CHAT_SESSION_SECRET=segredo_para_assinar_a_sessao_do_chat
```

Sem essa variável, a assinatura usa a service role — que nunca vai para o navegador.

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

O adaptador faz `POST {PIX_GATEWAY_URL}/charges` com `Authorization: Bearer …` e aceita as respostas `data.external_id`/`externalId`/`id`, `copy_paste`/`copyPaste`/`brcode`/`pix_code`, `qr_code`/`qrCode`/`qr_code_url`/`qr_image` e `expires_at`/`expiresAt`. A consulta de status usa `GET {PIX_GATEWAY_URL}/charges/{external_id}`. Escolha **PIX dinâmico via gateway** em `/pix` somente após configurar essas variáveis no servidor; sem elas, a IA encaminha para a lojista em vez de inventar uma cobrança.

### Comprovantes e confirmação financeira

1. Após enviar a chave/valor, a IA pede exatamente: `Assim que realizar o pagamento, envie seu comprovante PIX aqui para confirmarmos sua compra e liberar seu acesso! 💜`.
2. A cliente envia imagem ou PDF pelo botão “Comprovante” do chat. O arquivo é salvo no bucket privado `meell-media` em `userId/receipts/conversationId/` — nunca em bucket público.
3. A IA extrai os dados do comprovante (`RECEIPT_AI_MODEL`, padrão `openai/gpt-6-astra`) e o sistema compara valor, beneficiário, data e identificadores, além de rejeitar hash de arquivo ou ID de transação repetidos.
4. Se o gateway confirmar o pagamento, a cobrança é marcada como paga; caso contrário o comprovante fica em `Aguardando confirmação financeira` ou `Aguardando análise humana`. A lojista também pode confirmar explicitamente em `/pix`.
5. Somente após confirmação real, a venda é registrada em `sales`, nasce a notificação `💰 VENDA REALIZADA!` e a cliente recebe exatamente: `Pagamento confirmado! 💜 Sua compra foi aprovada com sucesso. Estamos preparando seu acesso e você receberá as orientações para começar a aproveitar seu produto!`.

```env
# opcional: modelo de visão usado na leitura do comprovante (servidor)
RECEIPT_AI_MODEL=openai/gpt-6-astra
```

A leitura por IA é apenas apoio: inconsistências encaminham para análise humana, e nenhuma imagem, texto ou "paguei" marca uma cobrança como paga.

Webhook de confirmação: `POST /api/public/pix/webhook` (e `GET` para checar `configured`). O corpo aceito é `{ "external_id": "...", "status": "paid" }` (ou `data.external_id`/`data.status`, `payment_status`). Assinatura obrigatória em `x-pix-signature-256` (ou `x-hub-signature-256`), HMAC SHA-256 do corpo cru em hex ou base64, com o prefixo `sha256=` opcional. Status aceitos: `paid`/`approved`/`confirmed`/`pago`/`concluido`, `expired`/`vencido`, `refunded`/`reembolsado`, `cancelled`/`cancelado`, `pending`/`created`. Sem segredo configurado, o endpoint responde `503 configured:false` — nunca simula pagamento.

> **Importante:** dizer “paguei” ou enviar comprovante **nunca** marca uma cobrança como paga. Só o webhook assinado do gateway, a consulta real ao gateway feita no pipeline ou a confirmação manual em `/pix` atualiza o status. Quando confirmado, a conversa é fechada como venda, o valor é registrado, a notificação aparece no painel e a mensagem de aprovação é enviada à cliente.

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

A publicação é feita pelo repositório conectado ao Lovable: commitar e fazer push na branch principal dispara o deploy. Não usar `wrangler deploy` para este projeto.

Configure as variáveis de ambiente acima também nos Secrets do servidor do Lovable. `SUPABASE_SERVICE_ROLE_KEY`, `PUBLIC_CHAT_SESSION_SECRET` e `PIX_GATEWAY_*` existem apenas no servidor. As variáveis `VITE_*` não entram em Secrets: o bundle é público.

## Segurança

- O chat público usa cookie HttpOnly assinado; `user_id` e `conversation_id` enviados pelo navegador nunca são confiáveis.
- Tokens de link têm 256 bits e só o hash é gravado; revogar o link invalida o token imediatamente.
- Webhook do PIX valida HMAC `x-pix-signature-256` antes de atualizar qualquer cobrança; sem segredo, falha fechado (`503`).
- Fallback fail-closed: sem credenciais reais, o gateway reporta `configured:false`.
- Nenhuma chave privada é exposta ao cliente ou persistida em tabelas do Supabase. Chaves PIX são dados públicos de recebimento cadastrados pelo lojista; tokens de gateway ficam só no servidor.
- Automações, configuração, chat e cobranças PIX usam escopo por lojista (`user_id`) via RLS/verificação no servidor.
- Comprovantes ficam fora de buckets públicos; o painel abre apenas signed URLs com validade curta. Dados de pagamento e convites são auditados em `payment_audit_logs`, e senhas nunca são geradas ou enviadas em texto aberto — a cliente define a própria senha pelo convite do Supabase Auth.
