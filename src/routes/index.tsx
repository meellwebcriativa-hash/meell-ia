import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  MessageSquareText,
  ScrollText,
  ShoppingBag,
  Smartphone,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { OFFICIAL_MASCOT_AVATAR_URL, OFFICIAL_MASCOT_HERO_URL } from "@/lib/mascot";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Meell IA — Plataforma Inteligente de Atendimento e Vendas" },
      {
        name: "description",
        content:
          "Plataforma SaaS completa da Meell IA: central de atendimento estilo WhatsApp Web, scripts de venda, catálogo com checkout individual e cérebro de conhecimento.",
      },
      {
        property: "og:title",
        content: "Meell IA — Plataforma Inteligente de Atendimento e Vendas",
      },
      {
        property: "og:description",
        content:
          "Atendimento humanizado e vendas automatizadas com a assistente inteligente Meell IA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomeEntrance,
});

const HIGHLIGHTS = [
  {
    icon: MessageSquareText,
    title: "Central Estilo WhatsApp Web",
    desc: "Três colunas em tempo real com histórico, anexos, áudio, funil da cliente e assistente flutuante.",
  },
  {
    icon: ScrollText,
    title: "Scripts Inteligentes por Etapas",
    desc: "Configure o roteiro uma vez: a Meell IA segue a ordem adaptando-se às dúvidas sem reiniciar.",
  },
  {
    icon: ShoppingBag,
    title: "Catálogo com Checkouts Próprios",
    desc: "Cada produto possui preço, promoção, benefícios, FAQs e link exato de checkout e apresentação.",
  },
  {
    icon: BrainCircuit,
    title: "Cérebro e Personalidade",
    desc: "Ensine com textos e arquivos (PDF, DOCX, planilhas) e molde o tom de voz e regras da marca.",
  },
  {
    icon: Smartphone,
    title: "Pronta para WhatsApp Business",
    desc: "Arquitetura modular preparada para conexão oficial, webhooks e expansão de provedores de IA.",
  },
];

function HomeEntrance() {
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active) setSignedInEmail(data.user?.email ?? null);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src={OFFICIAL_MASCOT_AVATAR_URL}
              alt="Meell IA"
              className="size-9 rounded-xl border border-brand-pink/40 object-cover"
            />
            <span className="font-display text-xl font-extrabold tracking-tight text-primary">
              Meell <span className="text-brand-pink">IA</span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            {signedInEmail ? (
              <Button asChild variant="brand">
                <Link to="/dashboard">
                  Abrir Painel
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/auth" search={{ redirect: undefined }}>
                    Entrar
                  </Link>
                </Button>
                <Button asChild variant="brand" size="sm">
                  <Link to="/auth" search={{ redirect: undefined }}>
                    Começar agora
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden border-b bg-gradient-to-b from-brand-lilac/45 via-background to-background">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20 lg:px-8">
          <div className="space-y-6 lg:col-span-6">
            <Badge
              variant="secondary"
              className="rounded-full px-3.5 py-1 text-xs font-semibold text-primary"
            >
              Plataforma SaaS de Atendimento e Vendas
            </Badge>

            <h1 className="font-display text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-6xl leading-[1.08]">
              Sua vendedora inteligente que <span className="text-primary">acolhe, encanta</span> e{" "}
              <span className="text-brand-pink">conduz até a compra</span>.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              A Meell IA une central de conversas estilo WhatsApp Web, scripts estratégicos,
              catálogo com checkouts independentes e base de conhecimento para transformar
              atendimentos em vendas reais.
            </p>

            <ul className="grid gap-2 text-sm text-foreground sm:grid-cols-2">
              {[
                "Atendimento humanizado sem respostas robóticas",
                "Métricas reais em tempo real no dashboard",
                "Quebra de objeções sem inventar preços",
                "Pronta para WhatsApp Business e múltiplos modelos",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0 text-brand-pink" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {signedInEmail ? (
                <Button asChild variant="brand" size="lg" className="h-12 px-7 text-base">
                  <Link to="/dashboard">
                    Acessar Meu Painel ({signedInEmail})
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              ) : (
                <>
                  <Button asChild variant="brand" size="lg" className="h-12 px-7 text-base">
                    <Link to="/auth" search={{ redirect: undefined }}>
                      Entrar na Plataforma
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg" className="h-12 px-6 text-base">
                    <Link to="/auth" search={{ redirect: "/atendimento" }}>
                      Ir para Central de Atendimento
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border-2 border-primary/15 bg-card p-2 meell-shadow">
              <img
                src={OFFICIAL_MASCOT_HERO_URL}
                alt="Mascote oficial Meell IA — Meu robô de vendas"
                className="w-full rounded-2xl object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Estrutura completa para operar sua máquina de vendas
          </h2>
          <p className="mt-2 text-sm text-muted-foreground sm:text-base">
            Cada módulo foi desenhado para trabalhar integrado, com dados persistidos em nuvem e
            segurança por conta.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {HIGHLIGHTS.map((item) => (
            <div
              key={item.title}
              className="meell-card p-6 transition-transform hover:-translate-y-0.5"
            >
              <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-brand-lilac text-primary">
                <item.icon className="size-5" />
              </div>
              <h3 className="font-display text-base font-bold text-foreground">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
