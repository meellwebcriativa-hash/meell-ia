-- Meell IA — Links públicos de chat para anúncios (Meta Ads)
-- Aplicar no SQL Editor do Supabase (projeto zyajapswfekdicivcbei). Idempotente.
--
-- O link é por LOJA/CAMPANHA, não por conversa: cada clique cria uma conversa nova
-- com canal "web_chat", que aparece normalmente na Central de Atendimento.
-- O token bruto nunca é gravado: o banco guarda apenas o SHA-256 dele.
-- Não há GRANT nem política para anon: o visitante só fala com os endpoints
-- /api/public/chat/*, que usam service role no servidor.

CREATE TABLE IF NOT EXISTS public.public_chat_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT 'Anúncios',
  campaign_name TEXT NOT NULL DEFAULT '',
  ad_name TEXT NOT NULL DEFAULT '',
  flow_name TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  max_uses INTEGER,
  uses_count INTEGER NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  CONSTRAINT public_chat_links_uses_nonnegative CHECK (uses_count >= 0),
  CONSTRAINT public_chat_links_max_uses_positive CHECK (max_uses IS NULL OR max_uses > 0)
);

CREATE INDEX IF NOT EXISTS public_chat_links_user_created_idx
  ON public.public_chat_links (user_id, created_at DESC);

REVOKE ALL ON public.public_chat_links FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_chat_links TO authenticated;
GRANT ALL ON public.public_chat_links TO service_role;
ALTER TABLE public.public_chat_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own public_chat_links" ON public.public_chat_links;
DROP POLICY IF EXISTS "Users insert own public_chat_links" ON public.public_chat_links;
DROP POLICY IF EXISTS "Users update own public_chat_links" ON public.public_chat_links;
DROP POLICY IF EXISTS "Users delete own public_chat_links" ON public.public_chat_links;

CREATE POLICY "Users select own public_chat_links" ON public.public_chat_links
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own public_chat_links" ON public.public_chat_links
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own public_chat_links" ON public.public_chat_links
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own public_chat_links" ON public.public_chat_links
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
