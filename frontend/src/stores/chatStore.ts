import { create } from "zustand";

export type ChatMessage = {
  id: string;
  sender: "user" | "ai";
  timestamp: number;
  content: string;
  workflow_update?: unknown;
};

type State = {
  messages: ChatMessage[];
  addMessage: (m: ChatMessage) => void;
  clearMessages: () => void;
};

export const useChatStore = create<State>((set) => ({
  messages: [],
  addMessage: (m) => set((s) => ({ messages: [...s.messages, m] })),
  clearMessages: () => set({ messages: [] }),
}));
