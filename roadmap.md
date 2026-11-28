# Roadmap — Meell IA

- [x] Ativar Lovable Cloud, autenticação (E-mail, Google e Lovable) e bucket privado `meell-media`
- [x] Criar esquema completo do banco de dados com RLS e Realtime (`profiles`, `ai_personalities`, `products`, `knowledge_items`, `sales_scripts`, `conversations`, `messages`, `automations`, `whatsapp_connections`, `whatsapp_connection_logs`, `integration_configs`)
- [x] Hospedar mascote oficial Meell IA (ilustração completa e avatar)
- [x] Definir design system Meell IA (`src/styles.css`, tipografia Outfit + DM Sans, tokens semânticos)
- [ ] Implementar módulos de domínio, motor Meell IA (server functions + prompt builder) e serviço de mídia assinada
- [ ] Construir autenticação (`/auth`, `/reset-password`), entrada pública (`/`) e layout autenticado (`AppShell` + `MascotWidget`)
- [ ] Construir Dashboard Principal com métricas 100% reais e gráficos de desempenho
- [ ] Construir Central de Atendimento estilo WhatsApp Web (3 colunas, anexos, áudio, indicadores de digitação, painel cliente e widget interativo da mascote)
- [ ] Construir Scripts de Atendimento (etapas, reordenação, duplicação, condições, mídias, alternativas e prévia)
- [ ] Construir Catálogo de Produtos (capa, promoção, benefícios, FAQs e links independentes)
- [ ] Construir Base de Conhecimento (textos e upload de arquivos multi-formato)
- [ ] Construir Personalidade da Meell, Central de Automações, Conectar WhatsApp (com webhook contratual) e Configurações Gerais (incluindo upload da mascote)
- [ ] Escrever testes unitários das regras de negócio (métricas reais e motor de scripts/prompt) e verificar tudo no navegador e logs