import { createContext, useContext, useState, type ReactNode } from "react";

export interface ActiveConversationContextData {
  conversationId: string;
  customerName: string;
  funnelStage: string;
  aiAutoEnabled: boolean;
  onToggleConversationAi: (enabled: boolean) => void;
  onTakeOverManual: () => void;
  onInsertSuggestion: (text: string) => void;
}

interface MascotContextValue {
  activeConversation: ActiveConversationContextData | null;
  setActiveConversation: (data: ActiveConversationContextData | null) => void;
}

const MascotContext = createContext<MascotContextValue>({
  activeConversation: null,
  setActiveConversation: () => {},
});

export function MascotProvider({ children }: { children: ReactNode }) {
  const [activeConversation, setActiveConversation] =
    useState<ActiveConversationContextData | null>(null);

  return (
    <MascotContext.Provider value={{ activeConversation, setActiveConversation }}>
      {children}
    </MascotContext.Provider>
  );
}

export function useMascotContext() {
  return useContext(MascotContext);
}
