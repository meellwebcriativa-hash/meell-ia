-- Meell IA — PIX como fechamento padrão
-- Aplicar no SQL Editor do Supabase do projeto (ou via Lovable).
-- Este arquivo é idempotente: pode ser executado mais de uma vez.

-- 1. Configuração PIX da loja (uma por lojista)
CREATE TABLE IF NOT EXISTS public.pix_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  key_type TEXT NOT NULL DEFAULT 'email' CHECK (key_type IN ('cpf', 'cnpj', 'email', 'phone', 'random')),
  pix_key TEXT NOT NULL DEFAULT '',
  beneficiary_name TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  additional_instructions TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'static' CHECK (provider IN ('static', 'gateway')),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pix_configs TO authenticated;
GRANT ALL ON public.pix_configs TO service_role;
ALTER TABLE public.pix_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own pix_configs" ON public.pix_configs;
DROP POLICY IF EXISTS "Users insert own pix_configs" ON public.pix_configs;
DROP POLICY IF EXISTS "Users update own pix_configs" ON public.pix_configs;
DROP POLICY IF EXISTS "Users delete own pix_configs" ON public.pix_configs;
CREATE POLICY "Users select own pix_configs" ON public.pix_configs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own pix_configs" ON public.pix_configs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own pix_configs" ON public.pix_configs FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own pix_configs" ON public.pix_configs FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

DROP TRIGGER IF EXISTS pix_configs_set_updated_at ON public.pix_configs;
CREATE TRIGGER pix_configs_set_updated_at BEFORE UPDATE ON public.pix_configs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Planos por produto (cada produto pode ter vários planos e chaves PIX diferentes)
CREATE TABLE IF NOT EXISTS public.product_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(12,2) NOT NULL DEFAULT 0,
  promo_price NUMERIC(12,2),
  checkout_url TEXT NOT NULL DEFAULT '',
  key_type TEXT CHECK (key_type IN ('cpf', 'cnpj', 'email', 'phone', 'random')),
  pix_key TEXT NOT NULL DEFAULT '',
  beneficiary_name TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  additional_instructions TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_plans_user_product_idx ON public.product_plans (user_id, product_id, sort_order);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_plans TO authenticated;
GRANT ALL ON public.product_plans TO service_role;
ALTER TABLE public.product_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own product_plans" ON public.product_plans;
DROP POLICY IF EXISTS "Users insert own product_plans" ON public.product_plans;
DROP POLICY IF EXISTS "Users update own product_plans" ON public.product_plans;
DROP POLICY IF EXISTS "Users delete own product_plans" ON public.product_plans;
CREATE POLICY "Users select own product_plans" ON public.product_plans FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own product_plans" ON public.product_plans FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own product_plans" ON public.product_plans FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own product_plans" ON public.product_plans FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

DROP TRIGGER IF EXISTS product_plans_set_updated_at ON public.product_plans;
CREATE TRIGGER product_plans_set_updated_at BEFORE UPDATE ON public.product_plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Cobranças/cartões PIX enviados na conversa
CREATE TABLE IF NOT EXISTS public.pix_charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  plan_id UUID REFERENCES public.product_plans(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL DEFAULT '',
  plan_name TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BRL',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'refunded', 'cancelled')),
  method TEXT NOT NULL DEFAULT 'static' CHECK (method IN ('static', 'dynamic')),
  provider TEXT NOT NULL DEFAULT 'static',
  external_id TEXT NOT NULL DEFAULT '',
  key_type TEXT NOT NULL,
  pix_key TEXT NOT NULL,
  beneficiary_name TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  copy_paste TEXT NOT NULL DEFAULT '',
  qr_image_path TEXT,
  expires_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  confirmation_source TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS pix_charges_user_external_id_idx ON public.pix_charges (user_id, external_id) WHERE external_id <> '';
CREATE INDEX IF NOT EXISTS pix_charges_conversation_idx ON public.pix_charges (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS pix_charges_user_status_idx ON public.pix_charges (user_id, status, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pix_charges TO authenticated;
GRANT ALL ON public.pix_charges TO service_role;
ALTER TABLE public.pix_charges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own pix_charges" ON public.pix_charges;
DROP POLICY IF EXISTS "Users insert own pix_charges" ON public.pix_charges;
DROP POLICY IF EXISTS "Users update own pix_charges" ON public.pix_charges;
DROP POLICY IF EXISTS "Users delete own pix_charges" ON public.pix_charges;
CREATE POLICY "Users select own pix_charges" ON public.pix_charges FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own pix_charges" ON public.pix_charges FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own pix_charges" ON public.pix_charges FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own pix_charges" ON public.pix_charges FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

DROP TRIGGER IF EXISTS pix_charges_set_updated_at ON public.pix_charges;
CREATE TRIGGER pix_charges_set_updated_at BEFORE UPDATE ON public.pix_charges FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Realtime para o card atualizar status sem recarregar a tela.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'pix_charges'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pix_charges;
  END IF;
END $$;
