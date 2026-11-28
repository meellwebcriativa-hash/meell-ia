import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ArrowLeft, Loader2, Lock, Mail, User } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { LovableSignInButton } from "@/components/auth/LovableSignInButton";
import { OFFICIAL_MASCOT_AVATAR_URL, OFFICIAL_MASCOT_HERO_URL } from "@/lib/mascot";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

const authSearchSchema = z.object({
  redirect: z.string().optional(),
});

function safeRedirectPath(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/auth")) {
    return "/dashboard";
  }
  return raw;
}

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => authSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Entrar — Meell IA" },
      { name: "description", content: "Acesse sua conta da plataforma Meell IA." },
      { property: "og:title", content: "Entrar — Meell IA" },
      { property: "og:description", content: "Acesse sua conta da plataforma Meell IA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { redirect: redirectParam } = Route.useSearch();
  const navigate = useNavigate();
  const targetPath = safeRedirectPath(redirectParam);

  const [tab, setTab] = useState<"login" | "signup" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        const stored = sessionStorage.getItem("meell_post_auth_redirect");
        if (stored) sessionStorage.removeItem("meell_post_auth_redirect");
        navigate({ to: safeRedirectPath(stored ?? targetPath), replace: true });
      }
    });
  }, [navigate, targetPath]);

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Informe seu e-mail e senha.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) {
      toast.error(
        error.message === "Invalid login credentials"
          ? "E-mail ou senha incorretos."
          : error.message,
      );
      return;
    }
    toast.success("Bem-vinda de volta à Meell IA!");
    navigate({ to: targetPath, replace: true });
  }

  async function handleEmailSignup(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      toast.error("Preencha seu nome, e-mail válido e senha com no mínimo 6 caracteres.");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: `${window.location.origin}/auth`,
      },
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (data.session) {
      toast.success("Conta criada com sucesso!");
      navigate({ to: targetPath, replace: true });
    } else {
      toast.success(
        "Cadastro realizado! Confira seu e-mail para confirmar a conta antes de entrar.",
      );
      setTab("login");
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Informe o e-mail da sua conta.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Enviamos um link de recuperação para o seu e-mail.");
    setTab("login");
  }

  async function handleSocial(provider: "google" | "lovable") {
    setBusy(true);
    sessionStorage.setItem("meell_post_auth_redirect", targetPath);
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: `${window.location.origin}/auth`,
    });
    if (result.error) {
      setBusy(false);
      toast.error(result.error.message || "Falha ao entrar com provedor social.");
      return;
    }
    if (result.redirected) return;
    setBusy(false);
    navigate({ to: targetPath, replace: true });
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-12">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-lilac/50 p-10 lg:col-span-6 lg:flex">
        <Link to="/" className="flex items-center gap-2.5">
          <img
            src={OFFICIAL_MASCOT_AVATAR_URL}
            alt="Meell IA"
            className="size-10 rounded-xl border border-brand-pink/40 object-cover"
          />
          <span className="font-display text-2xl font-extrabold text-primary">
            Meell <span className="text-brand-pink">IA</span>
          </span>
        </Link>

        <div className="my-auto space-y-6 py-8">
          <div className="overflow-hidden rounded-3xl border-2 border-primary/15 bg-card p-2 meell-shadow">
            <img
              src={OFFICIAL_MASCOT_HERO_URL}
              alt="Mascote oficial Meell IA"
              className="w-full rounded-2xl object-cover"
            />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-foreground">
              Seu robô de vendas humanizado, 24h ao lado da sua operação.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Gerencie conversas estilo WhatsApp Web, scripts inteligentes, produtos com checkouts
              dedicados e o cérebro de conhecimento da sua marca em um único painel.
            </p>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Meell IA — Plataforma Inteligente de Atendimento e Vendas
        </p>
      </div>

      <div className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-6 lg:px-14">
        <div className="mx-auto w-full max-w-md space-y-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="size-3.5" />
            Voltar à página inicial
          </Link>

          <div className="flex items-center gap-3 lg:hidden">
            <img
              src={OFFICIAL_MASCOT_AVATAR_URL}
              alt="Meell IA"
              className="size-12 rounded-2xl border border-brand-pink/40 object-cover"
            />
            <div>
              <h1 className="font-display text-2xl font-extrabold text-primary">
                Meell <span className="text-brand-pink">IA</span>
              </h1>
              <p className="text-xs text-muted-foreground">Plataforma de Atendimento e Vendas</p>
            </div>
          </div>

          <div className="meell-card p-6 sm:p-8">
            <Tabs value={tab} onValueChange={(v) => setTab(v as "login" | "signup" | "forgot")}>
              <TabsList className="mb-6 grid w-full grid-cols-2">
                <TabsTrigger value="login">Entrar</TabsTrigger>
                <TabsTrigger value="signup">Criar Conta</TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="space-y-4">
                <div className="space-y-2.5">
                  <GoogleSignInButton onClick={() => handleSocial("google")} disabled={busy} />
                  <LovableSignInButton onClick={() => handleSocial("lovable")} disabled={busy} />
                </div>

                <div className="relative my-4 flex items-center">
                  <div className="flex-1 border-t" />
                  <span className="px-3 text-xs text-muted-foreground">ou com e-mail</span>
                  <div className="flex-1 border-t" />
                </div>

                <form onSubmit={handleEmailLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-email">E-mail</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        placeholder="voce@suaempresa.com.br"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="login-password">Senha</Label>
                      <button
                        type="button"
                        onClick={() => setTab("forgot")}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Esqueci minha senha
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="login-password"
                        type="password"
                        autoComplete="current-password"
                        placeholder="Sua senha"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <Button type="submit" variant="brand" className="h-11 w-full" disabled={busy}>
                    {busy && <Loader2 className="size-4 animate-spin" />}
                    Entrar no Painel
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup" className="space-y-4">
                <div className="space-y-2.5">
                  <GoogleSignInButton onClick={() => handleSocial("google")} disabled={busy} />
                  <LovableSignInButton onClick={() => handleSocial("lovable")} disabled={busy} />
                </div>

                <div className="relative my-4 flex items-center">
                  <div className="flex-1 border-t" />
                  <span className="px-3 text-xs text-muted-foreground">ou cadastre com e-mail</span>
                  <div className="flex-1 border-t" />
                </div>

                <form onSubmit={handleEmailSignup} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-name">Seu nome</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="signup-name"
                        type="text"
                        placeholder="Ex: Mellody Goulart"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="signup-email">E-mail</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        placeholder="voce@suaempresa.com.br"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="signup-password">Senha (mín. 6 caracteres)</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="signup-password"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Crie uma senha segura"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pl-9"
                        minLength={6}
                        required
                      />
                    </div>
                  </div>

                  <Button type="submit" variant="brand" className="h-11 w-full" disabled={busy}>
                    {busy && <Loader2 className="size-4 animate-spin" />}
                    Criar Minha Conta
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="forgot" className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Informe o e-mail da sua conta para receber o link de redefinição de senha.
                </p>
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="forgot-email">E-mail</Label>
                    <Input
                      id="forgot-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@suaempresa.com.br"
                      required
                    />
                  </div>
                  <Button type="submit" variant="brand" className="h-11 w-full" disabled={busy}>
                    {busy && <Loader2 className="size-4 animate-spin" />}
                    Enviar link de recuperação
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => setTab("login")}
                  >
                    Voltar para o login
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
}
