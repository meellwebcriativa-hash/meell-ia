import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Hand, Loader2, RefreshCw, Send, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { resolveMascotUrl } from "@/lib/mascot";
import { supabase } from "@/integrations/supabase/client";
import { analyzeConversationFn } from "@/modules/ai/engine.functions";
import { FUNNEL_STAGE_LABELS } from "@/modules/ai/types";
import { useMascotContext } from "./MascotContext";

interface MascotWidgetProps {
  userId: string;
  mascotSignedUrl: string | null;
  globalAiEnabled: boolean;
  assistantName: string;
}

export function MascotWidget({
  userId,
  mascotSignedUrl,
  globalAiEnabled,
  assistantName,
}: MascotWidgetProps) {
  const [open, setOpen] = useState(false);
  const [analysis, setAnalysis] = useState<{
    conversationId: string;
    summary: string;
    suggestions: string[];
  } | null>(null);

  const { activeConversation } = useMascotContext();
  const queryClient = useQueryClient();
  const analyzeConversation = useServerFn(analyzeConversationFn);

  const analyzeMutation = useMutation({
    mutationFn: (conversationId: string) => analyzeConversation({ data: { conversationId } }),
    onSuccess: (res, conversationId) => {
      setAnalysis({ conversationId, summary: res.summary, suggestions: res.suggestions });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Erro ao analisar conversa.");
    },
  });

  const toggleGlobalAi = useMutation({
    mutationFn: async (enabled: boolean) => {
      const { error } = await supabase
        .from("profiles")
        .update({ ai_enabled: enabled })
        .eq("id", userId);
      if (error) throw error;
      return enabled;
    },
    onSuccess: (enabled) => {
      queryClient.invalidateQueries({ queryKey: ["profile", userId] });
      toast.success(enabled ? "Meell IA ativada globalmente." : "Meell IA pausada globalmente.");
    },
    onError: () => toast.error("Não foi possível atualizar o status da IA."),
  });

  useEffect(() => {
    if (
      open &&
      activeConversation &&
      analysis?.conversationId !== activeConversation.conversationId &&
      !analyzeMutation.isPending
    ) {
      analyzeMutation.mutate(activeConversation.conversationId);
    }
  }, [open, activeConversation?.conversationId]);

  const avatarSrc = resolveMascotUrl(mascotSignedUrl, "avatar");
  const isEffectivelyOn = activeConversation
    ? globalAiEnabled && activeConversation.aiAutoEnabled
    : globalAiEnabled;

  return (
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      {open && (
        <div className="meell-card w-[calc(100vw-2rem)] max-w-[370px] overflow-hidden border-primary/20 shadow-2xl animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div className="meell-gradient flex items-center justify-between px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-3">
              <img
                src={avatarSrc}
                alt={assistantName}
                className="size-11 rounded-full border-2 border-primary-foreground/70 object-cover bg-card"
              />
              <div>
                <p className="font-display text-sm font-bold leading-tight">{assistantName}</p>
                <p className="text-xs text-primary-foreground/85">
                  {isEffectivelyOn
                    ? "Atendimento automático ativo"
                    : "Atendimento automático pausado"}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setOpen(false)}
              aria-label="Fechar painel da mascote"
              className="size-8 rounded-full text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
            >
              <X className="size-4" />
            </Button>
          </div>

          <div className="max-h-[70vh] space-y-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between rounded-xl bg-secondary/70 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  className={`size-2.5 rounded-full ${
                    isEffectivelyOn ? "bg-status-online" : "bg-status-waiting"
                  }`}
                />
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    {activeConversation ? "IA nesta conversa" : "Status global da IA"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {isEffectivelyOn ? "Respondendo e conduzindo vendas" : "Modo manual / pausado"}
                  </p>
                </div>
              </div>
              <Switch
                checked={activeConversation ? activeConversation.aiAutoEnabled : globalAiEnabled}
                onCheckedChange={(checked) => {
                  if (activeConversation) {
                    activeConversation.onToggleConversationAi(checked);
                  } else {
                    toggleGlobalAi.mutate(checked);
                  }
                }}
                aria-label="Ativar ou pausar atendimento automático"
              />
            </div>

            {activeConversation ? (
              <>
                <div className="space-y-2 rounded-xl border bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">
                      Resumo: {activeConversation.customerName}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary" className="text-[10px]">
                        {FUNNEL_STAGE_LABELS[activeConversation.funnelStage] ??
                          activeConversation.funnelStage}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        disabled={analyzeMutation.isPending}
                        onClick={() => analyzeMutation.mutate(activeConversation.conversationId)}
                        aria-label="Atualizar resumo da conversa"
                      >
                        <RefreshCw
                          className={`size-3.5 ${analyzeMutation.isPending ? "animate-spin" : ""}`}
                        />
                      </Button>
                    </div>
                  </div>
                  {analyzeMutation.isPending ? (
                    <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                      <Loader2 className="size-3.5 animate-spin text-primary" />
                      Analisando histórico real da conversa...
                    </div>
                  ) : (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {analysis?.conversationId === activeConversation.conversationId
                        ? analysis.summary
                        : "Clique em atualizar para gerar o resumo inteligente desta conversa."}
                    </p>
                  )}
                </div>

                {analysis?.conversationId === activeConversation.conversationId &&
                  analysis.suggestions.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-foreground">
                        Sugestões de abordagem
                      </p>
                      <div className="space-y-1.5">
                        {analysis.suggestions.map((suggestion, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              activeConversation.onInsertSuggestion(suggestion);
                              setOpen(false);
                            }}
                            className="flex w-full items-start justify-between gap-2 rounded-lg border bg-secondary/40 p-2.5 text-left text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-brand-lilac/50"
                          >
                            <span className="leading-snug">{suggestion}</span>
                            <Send className="mt-0.5 size-3.5 shrink-0 text-primary" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                <Button
                  type="button"
                  variant="soft"
                  className="w-full"
                  onClick={() => {
                    activeConversation.onTakeOverManual();
                    setOpen(false);
                  }}
                >
                  <Hand className="size-4" />
                  Assumir atendimento manualmente
                </Button>
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Acompanho toda a operação da plataforma. Abra uma conversa na Central de
                  Atendimento para ver resumo ao vivo, sugestões estratégicas e controle manual.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button asChild variant="brand" size="sm" onClick={() => setOpen(false)}>
                    <Link to="/atendimento">Central</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" onClick={() => setOpen(false)}>
                    <Link to="/personalidade">Personalidade</Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Abrir assistente ${assistantName}`}
        className="group relative flex items-center gap-2.5 rounded-full border-2 border-primary/25 bg-card p-1.5 pr-4 shadow-xl transition-transform hover:scale-[1.03] active:scale-[0.98] meell-mascot-float"
      >
        <div className="relative">
          <img
            src={avatarSrc}
            alt={assistantName}
            className={`size-13 rounded-full object-cover border-2 border-brand-pink ${
              isEffectivelyOn ? "meell-mascot-pulse" : ""
            }`}
          />
          <span
            className={`absolute right-0 bottom-0 size-3.5 rounded-full border-2 border-card ${
              isEffectivelyOn ? "bg-status-online" : "bg-status-waiting"
            }`}
          />
        </div>
        <div className="hidden text-left sm:block">
          <p className="font-display text-xs font-bold text-foreground leading-none">
            {assistantName}
          </p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-primary font-medium leading-none">
            <Bot className="size-3" />
            {isEffectivelyOn ? "Online" : "Pausada"}
          </p>
        </div>
      </button>
    </div>
  );
}
