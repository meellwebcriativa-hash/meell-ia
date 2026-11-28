-- Helper function for updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Profiles & General Settings
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  business_name TEXT NOT NULL DEFAULT 'Minha Loja',
  phone TEXT NOT NULL DEFAULT '',
  avatar_path TEXT,
  mascot_path TEXT,
  ai_enabled BOOLEAN NOT NULL DEFAULT true,
  ai_provider TEXT NOT NULL DEFAULT 'lovable_ai',
  ai_model TEXT NOT NULL DEFAULT 'openai/gpt-6-astra',
  ai_voice_enabled BOOLEAN NOT NULL DEFAULT false,
  ai_voice_provider TEXT NOT NULL DEFAULT 'unconfigured',
  notify_new_message BOOLEAN NOT NULL DEFAULT true,
  notify_sale_closed BOOLEAN NOT NULL DEFAULT true,
  notify_human_handoff BOOLEAN NOT NULL DEFAULT true,
  working_hours_enabled BOOLEAN NOT NULL DEFAULT false,
  working_hours_start TEXT NOT NULL DEFAULT '09:00',
  working_hours_end TEXT NOT NULL DEFAULT '18:00',
  privacy_lgpd_notice BOOLEAN NOT NULL DEFAULT true,
  security_session_timeout_min INTEGER NOT NULL DEFAULT 60,
  theme_accent TEXT NOT NULL DEFAULT 'lilas',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own profile" ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);
CREATE POLICY "Users delete own profile" ON public.profiles FOR DELETE TO authenticated USING ((select auth.uid()) = id);

CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. AI Personalities
CREATE TABLE public.ai_personalities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  assistant_name TEXT NOT NULL DEFAULT 'Meell IA',
  tone_of_voice TEXT NOT NULL DEFAULT 'acolhedor_consultivo',
  formality_level TEXT NOT NULL DEFAULT 'equilibrado',
  communication_style TEXT NOT NULL DEFAULT 'humanizado_persuasivo',
  emoji_usage TEXT NOT NULL DEFAULT 'moderado',
  response_length TEXT NOT NULL DEFAULT 'medio',
  initial_greeting TEXT NOT NULL DEFAULT 'Olá! 💜 Eu sou a Meell IA, assistente inteligente de vendas. Como posso ajudar você hoje?',
  product_presentation_style TEXT NOT NULL DEFAULT 'Apresentar benefícios práticos conectados à necessidade real da cliente, comparando opções quando fizer sentido e conduzindo com leveza até o link de checkout.',
  objection_handling_style TEXT NOT NULL DEFAULT 'Acolher a dúvida com empatia, responder com precisão usando apenas informações cadastradas e trabalhar objeções de preço, confiança e necessidade sem pressionar.',
  prohibited_behaviors TEXT NOT NULL DEFAULT 'Nunca inventar preços, condições, características, descontos ou garantias. Nunca criar falsa urgência. Nunca afirmar que é uma pessoa humana.',
  custom_instructions TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_personalities TO authenticated;
GRANT ALL ON public.ai_personalities TO service_role;
ALTER TABLE public.ai_personalities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own personality" ON public.ai_personalities FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own personality" ON public.ai_personalities FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own personality" ON public.ai_personalities FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own personality" ON public.ai_personalities FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TRIGGER ai_personalities_set_updated_at BEFORE UPDATE ON public.ai_personalities FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Products Catalog
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  cover_image_path TEXT,
  cover_image_url TEXT,
  description TEXT NOT NULL DEFAULT '',
  benefits TEXT[] NOT NULL DEFAULT '{}',
  price NUMERIC(12,2) NOT NULL DEFAULT 0,
  promo_price NUMERIC(12,2),
  target_audience TEXT NOT NULL DEFAULT '',
  faqs JSONB NOT NULL DEFAULT '[]'::jsonb,
  checkout_url TEXT NOT NULL DEFAULT '',
  presentation_url TEXT NOT NULL DEFAULT '',
  demo_url TEXT NOT NULL DEFAULT '',
  materials_url TEXT NOT NULL DEFAULT '',
  complementary_notes TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE INDEX products_user_created_idx ON public.products (user_id, created_at DESC);

CREATE POLICY "Users select own products" ON public.products FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own products" ON public.products FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own products" ON public.products FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own products" ON public.products FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TRIGGER products_set_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Knowledge Base
CREATE TABLE public.knowledge_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'negocio',
  content TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'texto',
  file_path TEXT,
  file_name TEXT,
  file_size INTEGER,
  external_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_items TO authenticated;
GRANT ALL ON public.knowledge_items TO service_role;
ALTER TABLE public.knowledge_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX knowledge_items_user_created_idx ON public.knowledge_items (user_id, created_at DESC);

CREATE POLICY "Users select own knowledge" ON public.knowledge_items FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own knowledge" ON public.knowledge_items FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own knowledge" ON public.knowledge_items FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own knowledge" ON public.knowledge_items FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TRIGGER knowledge_items_set_updated_at BEFORE UPDATE ON public.knowledge_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Sales Scripts
CREATE TABLE public.sales_scripts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_scripts TO authenticated;
GRANT ALL ON public.sales_scripts TO service_role;
ALTER TABLE public.sales_scripts ENABLE ROW LEVEL SECURITY;

CREATE INDEX sales_scripts_user_created_idx ON public.sales_scripts (user_id, created_at DESC);
CREATE INDEX sales_scripts_product_id_idx ON public.sales_scripts (product_id);

CREATE POLICY "Users select own scripts" ON public.sales_scripts FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own scripts" ON public.sales_scripts FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own scripts" ON public.sales_scripts FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own scripts" ON public.sales_scripts FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TRIGGER sales_scripts_set_updated_at BEFORE UPDATE ON public.sales_scripts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Conversations
CREATE TABLE public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  customer_avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'em_atendimento',
  funnel_stage TEXT NOT NULL DEFAULT 'recepcao',
  interest_summary TEXT NOT NULL DEFAULT '',
  interested_product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  active_script_id UUID REFERENCES public.sales_scripts(id) ON DELETE SET NULL,
  current_script_step INTEGER NOT NULL DEFAULT 0,
  potential_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  sale_closed BOOLEAN NOT NULL DEFAULT false,
  sale_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  sale_closed_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT '',
  ai_auto_enabled BOOLEAN NOT NULL DEFAULT true,
  unread_count INTEGER NOT NULL DEFAULT 0,
  last_message_preview TEXT NOT NULL DEFAULT '',
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  channel TEXT NOT NULL DEFAULT 'simulacao_interna',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE INDEX conversations_user_last_msg_idx ON public.conversations (user_id, last_message_at DESC);
CREATE INDEX conversations_product_idx ON public.conversations (interested_product_id);
CREATE INDEX conversations_script_idx ON public.conversations (active_script_id);

CREATE POLICY "Users select own conversations" ON public.conversations FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own conversations" ON public.conversations FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own conversations" ON public.conversations FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own conversations" ON public.conversations FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TRIGGER conversations_set_updated_at BEFORE UPDATE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Messages
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  sender_type TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  media_type TEXT NOT NULL DEFAULT 'text',
  media_path TEXT,
  media_url TEXT,
  media_name TEXT,
  audio_duration_seconds INTEGER,
  delivery_status TEXT NOT NULL DEFAULT 'sent',
  script_step_index INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX messages_conversation_created_idx ON public.messages (conversation_id, created_at ASC);
CREATE INDEX messages_user_created_idx ON public.messages (user_id, created_at DESC);

CREATE POLICY "Users select own messages" ON public.messages FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own messages" ON public.messages FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own messages" ON public.messages FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own messages" ON public.messages FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- 8. Automations
CREATE TABLE public.automations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  automation_type TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  trigger_delay_minutes INTEGER NOT NULL DEFAULT 0,
  message_template TEXT NOT NULL DEFAULT '',
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  requires_integration TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.automations TO authenticated;
GRANT ALL ON public.automations TO service_role;
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;

CREATE INDEX automations_user_type_idx ON public.automations (user_id, automation_type);

CREATE POLICY "Users select own automations" ON public.automations FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own automations" ON public.automations FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own automations" ON public.automations FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own automations" ON public.automations FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TRIGGER automations_set_updated_at BEFORE UPDATE ON public.automations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. WhatsApp Connections
CREATE TABLE public.whatsapp_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  provider_mode TEXT NOT NULL DEFAULT 'whatsapp_business_api',
  status TEXT NOT NULL DEFAULT 'disconnected',
  connected_phone TEXT,
  webhook_endpoint TEXT NOT NULL DEFAULT '/api/public/whatsapp/webhook',
  last_error TEXT,
  connected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_connections TO authenticated;
GRANT ALL ON public.whatsapp_connections TO service_role;
ALTER TABLE public.whatsapp_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own whatsapp connection" ON public.whatsapp_connections FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own whatsapp connection" ON public.whatsapp_connections FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own whatsapp connection" ON public.whatsapp_connections FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own whatsapp connection" ON public.whatsapp_connections FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TRIGGER whatsapp_connections_set_updated_at BEFORE UPDATE ON public.whatsapp_connections FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. WhatsApp Connection Logs
CREATE TABLE public.whatsapp_connection_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_connection_logs TO authenticated;
GRANT ALL ON public.whatsapp_connection_logs TO service_role;
ALTER TABLE public.whatsapp_connection_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX whatsapp_logs_user_created_idx ON public.whatsapp_connection_logs (user_id, created_at DESC);

CREATE POLICY "Users select own whatsapp logs" ON public.whatsapp_connection_logs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own whatsapp logs" ON public.whatsapp_connection_logs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own whatsapp logs" ON public.whatsapp_connection_logs FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- 11. Integration Configs (metadata only — never raw secrets)
CREATE TABLE public.integration_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  service_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  endpoint_url TEXT NOT NULL DEFAULT '',
  model_name TEXT NOT NULL DEFAULT '',
  secret_env_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_backend',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, service_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.integration_configs TO authenticated;
GRANT ALL ON public.integration_configs TO service_role;
ALTER TABLE public.integration_configs ENABLE ROW LEVEL SECURITY;

CREATE INDEX integration_configs_user_idx ON public.integration_configs (user_id);

CREATE POLICY "Users select own integrations" ON public.integration_configs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own integrations" ON public.integration_configs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own integrations" ON public.integration_configs FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own integrations" ON public.integration_configs FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TRIGGER integration_configs_set_updated_at BEFORE UPDATE ON public.integration_configs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Storage RLS policies for private meell-media bucket (folder scoped to user_id)
CREATE POLICY "Users read own media" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'meell-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Users upload own media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'meell-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Users update own media" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'meell-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Users delete own media" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'meell-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);

-- Realtime for live conversation updates
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- Automatic user bootstrap trigger on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.ai_personalities (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.whatsapp_connections (user_id, status)
  VALUES (NEW.id, 'disconnected')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
