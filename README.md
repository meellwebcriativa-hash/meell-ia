# Meell IA — Meu Robô de Vendas

Plataforma SaaS de atendimento e vendas automatizadas pelo WhatsApp. A aplicação reúne uma central estilo WhatsApp Web, motor de IA humanizado com memória contextual, scripts sequenciais, catálogo/checkouts, base de conhecimento, automações/follow-ups, atendimento humano, dashboard e integração real com a WhatsApp Business Cloud API.

## Funcionalidades

- **Central de atendimento** (`/atendimento`): conversas reais, busca/filtros, anexos, áudio, links, indicador de digitação, contexto da cliente, handoff humano/IA, troca de script/produto e registro de venda.
- **Motor Meell IA**: prompt humanizado, resposta estruturada, catálogo e conhecimento reais, atualização de funil/interesse/produto e handoff quando necessário.
- **Scripts de 7 etapas** (`/scripts`): recepção → identificação → apresentação → benefícios → dúvidas → fechamento → checkout, com reordenação e preview.
- **Produtos** (`/produtos`): preço, promoção, benefícios, FAQs, URLs de checkout/apresentação/demo/materiais e mídia no Storage.
- **Base de conhecimento** (`/conhecimento`): texto, arquivos e URLs usados como contexto da IA.
- **Automações** (`/automacoes`): follow-ups reais com execução manual e endpoint de cron protegido.
- **WhatsApp** (`/whatsapp`): validação real do Phone Number ID na Graph API, status da conexão, copiar webhook/cron e eventos.
- **Configurações** (`/configuracoes`): dados da loja, mascote oficial/personalizada, provedor/modelo de IA, notificações e expediente.
- **Dashboard** (`/dashboard`): métricas derivadas de conversas e vendas persistidas.

## Requisitos

- Node.js 20+ e npm.
- Projeto Supabase com o schema em `drizzle/migrations/0000_create_meell_ia_schema.sql` aplicado.
- Bucket `meell-media` criado no Storage (usado por mascote, produtos, conhecimento e chat).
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

Configure as variáveis de ambiente acima também no provedor de deploy. O `SUPABASE_SERVICE_ROLE_KEY` e as chaves do WhatsApp devem existir apenas no ambiente do servidor.

## Segurança

- Webhook valida token de verificação e assinatura HMAC `x-hub-signature-256` antes de processar qualquer mensagem.
- Fallback fail-closed: sem credenciais reais, a integração reporta `configured:false`.
- Nenhuma chave privada é exposta ao cliente ou persistida em tabelas do Supabase.
- As operações de WhatsApp e automações usam escopo por lojista (`user_id`).
