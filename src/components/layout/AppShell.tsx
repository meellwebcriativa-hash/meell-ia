import type { ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  CircleDollarSign,
  MessageSquareText,
  QrCode,
  ScrollText,
  ShoppingBag,
  BrainCircuit,
  HeartHandshake,
  Workflow,
  Smartphone,
  Settings,
  LogOut,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getSignedMediaUrl } from "@/lib/storage";
import { resolveMascotUrl } from "@/lib/mascot";
import { MascotProvider } from "./MascotContext";
import { MascotWidget } from "./MascotWidget";
import { SaleNotifier } from "./SaleNotifier";

const NAV_GROUPS = [
  {
    label: "Operação",
    items: [
      { title: "Dashboard", to: "/dashboard" as const, icon: LayoutDashboard },
      { title: "Vendas Confirmadas", to: "/vendas" as const, icon: CircleDollarSign },
      { title: "Central de Atendimento", to: "/atendimento" as const, icon: MessageSquareText },
    ],
  },
  {
    label: "Inteligência de Vendas",
    items: [
      { title: "Scripts de Atendimento", to: "/scripts" as const, icon: ScrollText },
      { title: "Catálogo de Produtos", to: "/produtos" as const, icon: ShoppingBag },
      { title: "PIX e Cobranças", to: "/pix" as const, icon: QrCode },
      { title: "Base de Conhecimento", to: "/conhecimento" as const, icon: BrainCircuit },
      { title: "Personalidade da Meell", to: "/personalidade" as const, icon: HeartHandshake },
      { title: "Automações", to: "/automacoes" as const, icon: Workflow },
    ],
  },
  {
    label: "Canais e Conta",
    items: [
      { title: "Conectar WhatsApp", to: "/whatsapp" as const, icon: Smartphone },
      { title: "Configurações", to: "/configuracoes" as const, icon: Settings },
    ],
  },
];

interface SidebarInnerProps {
  mascotUrl: string;
  businessName: string;
  userEmail: string;
  onSignOut: () => void;
}

function AppSidebarInner({ mascotUrl, businessName, userEmail, onSignOut }: SidebarInnerProps) {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({
    select: (s: { location: { pathname: string } }) => s.location.pathname,
  });

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <SidebarHeader className="border-b border-sidebar-border px-3 py-3.5">
        <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
          <img
            src={mascotUrl}
            alt="Meell IA"
            className="size-9 shrink-0 rounded-xl border border-brand-pink/40 object-cover shadow-xs"
          />
          {!collapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-base font-extrabold tracking-tight text-primary">
                  Meell
                </span>
                <span className="font-display text-base font-extrabold tracking-tight text-brand-pink">
                  IA
                </span>
              </div>
              <p className="truncate text-[11px] text-muted-foreground">{businessName}</p>
            </div>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-2 py-2">
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = pathname === item.to;
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.title}
                        className={
                          active
                            ? "bg-brand-lilac font-semibold text-primary hover:bg-brand-lilac"
                            : "text-sidebar-foreground hover:bg-secondary/80"
                        }
                      >
                        <Link to={item.to}>
                          <item.icon className="size-4" />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        <div className="flex items-center justify-between gap-2">
          {!collapsed && (
            <p className="min-w-0 truncate text-xs text-muted-foreground" title={userEmail}>
              {userEmail}
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            size={collapsed ? "icon" : "sm"}
            onClick={onSignOut}
            className="shrink-0 text-muted-foreground hover:text-destructive"
            title="Sair da conta"
          >
            <LogOut className="size-4" />
            {!collapsed && <span>Sair</span>}
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

interface AppShellProps {
  userId: string;
  userEmail: string;
  children: ReactNode;
}

export function AppShell({ userId, userEmail, children }: AppShellProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: profileData } = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const [{ data: profile }, { data: personality }, { data: wa }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase
          .from("ai_personalities")
          .select("assistant_name")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase.from("whatsapp_connections").select("status").eq("user_id", userId).maybeSingle(),
      ]);

      const mascotSignedUrl = profile?.mascot_path
        ? await getSignedMediaUrl(profile.mascot_path)
        : null;

      return {
        profile,
        assistantName: personality?.assistant_name || "Meell IA",
        whatsappStatus: wa?.status || "disconnected",
        mascotSignedUrl,
      };
    },
  });

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { redirect: undefined }, replace: true });
  }

  const mascotUrl = resolveMascotUrl(profileData?.mascotSignedUrl, "avatar");
  const globalAiEnabled = profileData?.profile?.ai_enabled ?? true;
  const whatsappConnected = profileData?.whatsappStatus === "connected";

  return (
    <MascotProvider>
      <SidebarProvider>
        <div className="flex min-h-screen w-full bg-background">
          <AppSidebarInner
            mascotUrl={mascotUrl}
            businessName={profileData?.profile?.business_name || "Minha Loja"}
            userEmail={userEmail}
            onSignOut={handleSignOut}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-card/90 px-4 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <SidebarTrigger />
                <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                  Plataforma Inteligente de Atendimento e Vendas
                </span>
              </div>
              <div className="flex items-center gap-2">
                <SaleNotifier
                  userId={userId}
                  soundEnabled={profileData?.profile?.sale_sound_enabled ?? true}
                  volume={profileData?.profile?.sale_sound_volume ?? 70}
                />
                <Badge
                  variant="secondary"
                  className="gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
                >
                  <span
                    className={`size-2 rounded-full ${
                      globalAiEnabled ? "bg-status-online" : "bg-status-waiting"
                    }`}
                  />
                  IA: {globalAiEnabled ? "Ativa" : "Pausada"}
                </Badge>
                <Link to="/whatsapp">
                  <Badge
                    variant="outline"
                    className="gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium hover:bg-secondary"
                  >
                    <span
                      className={`size-2 rounded-full ${
                        whatsappConnected ? "bg-status-online" : "bg-status-offline"
                      }`}
                    />
                    WhatsApp: {whatsappConnected ? "Conectado" : "Desconectado"}
                  </Badge>
                </Link>
              </div>
            </header>

            <main className="min-w-0 flex-1">{children}</main>
          </div>
        </div>

        <MascotWidget
          userId={userId}
          mascotSignedUrl={profileData?.mascotSignedUrl ?? null}
          globalAiEnabled={globalAiEnabled}
          assistantName={profileData?.assistantName || "Meell IA"}
        />
      </SidebarProvider>
    </MascotProvider>
  );
}
