-- Meell IA — Comprovantes PIX, vendas confirmadas, notificações e cadastro
-- Aplicar no SQL Editor do Supabase (ou via Lovable). Idempotente.
-- Não altera tabelas existentes além de adicionar colunas opcionais com DEFAULT.

-- 0. Colunas complementares em tabelas existentes -------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS sale_sound_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS sale_sound_volume INTEGER NOT NULL DEFAULT 70;

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS customer_email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS campaign_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ad_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS flow_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'awaiting_receipt';

ALTER TABLE public.pix_charges
  ADD COLUMN IF NOT EXISTS receipt_status TEXT NOT NULL DEFAULT 'awaiting_receipt',
  ADD COLUMN IF NOT EXISTS confirmed_by TEXT NOT NULL DEFAULT '';

ALTER TABLE public.product_plans
  ADD COLUMN IF NOT EXISTS signup_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS delivery_message TEXT NOT NULL DEFAULT '';

-- 1. Comprovantes enviados -------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  charge_id UUID REFERENCES public.pix_charges(id) ON DELETE SET NULL,
  message_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'receipt_received',
  extraction JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluation JSONB NOT NULL DEFAULT '{}'::jsonb,
  financial_status TEXT NOT NULL DEFAULT '',
  financial_reference TEXT NOT NULL DEFAULT '',
  duplicate_of UUID REFERENCES public.payment_receipts(id) ON DELETE SET NULL,
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  decision_reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_receipts_user_sha256_idx
  ON public.payment_receipts (user_id, sha256);
CREATE INDEX IF NOT EXISTS payment_receipts_conversation_idx
  ON public.payment_receipts (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_receipts_user_status_idx
  ON public.payment_receipts (user_id, status, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_receipts TO authenticated;
GRANT ALL ON public.payment_receipts TO service_role;
ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own payment_receipts" ON public.payment_receipts;
DROP POLICY IF EXISTS "Users insert own payment_receipts" ON public.payment_receipts;
DROP POLICY IF EXISTS "Users update own payment_receipts" ON public.payment_receipts;
DROP POLICY IF EXISTS "Users delete own payment_receipts" ON public.payment_receipts;
CREATE POLICY "Users select own payment_receipts" ON public.payment_receipts FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own payment_receipts" ON public.payment_receipts FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own payment_receipts" ON public.payment_receipts FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own payment_receipts" ON public.payment_receipts FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

DROP TRIGGER IF EXISTS payment_receipts_set_updated_at ON public.payment_receipts;
CREATE TRIGGER payment_receipts_set_updated_at BEFORE UPDATE ON public.payment_receipts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Vendas confirmadas ---------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  charge_id UUID REFERENCES public.pix_charges(id) ON DELETE SET NULL,
  receipt_id UUID REFERENCES public.payment_receipts(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  plan_id UUID REFERENCES public.product_plans(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL DEFAULT '',
  plan_name TEXT NOT NULL DEFAULT '',
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  payment_status TEXT NOT NULL DEFAULT 'paid',
  payment_method TEXT NOT NULL DEFAULT 'pix',
  transaction_id TEXT NOT NULL DEFAULT '',
  campaign_name TEXT NOT NULL DEFAULT '',
  ad_name TEXT NOT NULL DEFAULT '',
  flow_name TEXT NOT NULL DEFAULT '',
  registration_email TEXT NOT NULL DEFAULT '',
  registration_status TEXT NOT NULL DEFAULT 'pending',
  signup_url TEXT NOT NULL DEFAULT '',
  access_sent_at TIMESTAMPTZ,
  delivery_message TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS sales_user_charge_idx
  ON public.sales (user_id, charge_id) WHERE charge_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sales_user_paid_idx
  ON public.sales (user_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS sales_user_product_idx
  ON public.sales (user_id, product_id, plan_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales TO authenticated;
GRANT ALL ON public.sales TO service_role;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own sales" ON public.sales;
DROP POLICY IF EXISTS "Users insert own sales" ON public.sales;
DROP POLICY IF EXISTS "Users update own sales" ON public.sales;
DROP POLICY IF EXISTS "Users delete own sales" ON public.sales;
CREATE POLICY "Users select own sales" ON public.sales FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own sales" ON public.sales FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own sales" ON public.sales FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own sales" ON public.sales FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

DROP TRIGGER IF EXISTS sales_set_updated_at ON public.sales;
CREATE TRIGGER sales_set_updated_at BEFORE UPDATE ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Central de notificações ---------------------------------------------
CREATE TABLE IF NOT EXISTS public.sale_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES public.sales(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'sale_confirmed',
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sale_notifications_user_created_idx
  ON public.sale_notifications (user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sale_notifications TO authenticated;
GRANT ALL ON public.sale_notifications TO service_role;
ALTER TABLE public.sale_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own sale_notifications" ON public.sale_notifications;
DROP POLICY IF EXISTS "Users insert own sale_notifications" ON public.sale_notifications;
DROP POLICY IF EXISTS "Users update own sale_notifications" ON public.sale_notifications;
DROP POLICY IF EXISTS "Users delete own sale_notifications" ON public.sale_notifications;
CREATE POLICY "Users select own sale_notifications" ON public.sale_notifications FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own sale_notifications" ON public.sale_notifications FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own sale_notifications" ON public.sale_notifications FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own sale_notifications" ON public.sale_notifications FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- 4. Convites de acesso (sem senha em texto aberto) -----------------------
CREATE TABLE IF NOT EXISTS public.access_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  email TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'supabase_auth',
  reference TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS access_invites_sale_idx ON public.access_invites (sale_id, created_at DESC);

GRANT SELECT, UPDATE ON public.access_invites TO authenticated;
GRANT ALL ON public.access_invites TO service_role;
ALTER TABLE public.access_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own access_invites" ON public.access_invites;
DROP POLICY IF EXISTS "Users update own access_invites" ON public.access_invites;
CREATE POLICY "Users select own access_invites" ON public.access_invites FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users update own access_invites" ON public.access_invites FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

-- 5. Logs de auditoria ----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_audit_logs_user_created_idx
  ON public.payment_audit_logs (user_id, created_at DESC);

GRANT SELECT ON public.payment_audit_logs TO authenticated;
GRANT ALL ON public.payment_audit_logs TO service_role;
ALTER TABLE public.payment_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own payment_audit_logs" ON public.payment_audit_logs;
CREATE POLICY "Users select own payment_audit_logs" ON public.payment_audit_logs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

-- 6. Storage dos comprovantes --------------------------------------------
-- Os arquivos ficam no bucket privado "meell-media", criado pelo schema base,
-- em userId/receipts/conversationId/. As policies por pasta já existem no
-- schema base e exigem que o primeiro segmento seja o auth.uid() do dono.
-- Nenhum comprovante é servido por URL pública: o painel usa signed URLs.

-- 7. Realtime -------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sales'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sales;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sale_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sale_notifications;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payment_receipts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_receipts;
  END IF;
END $$;
