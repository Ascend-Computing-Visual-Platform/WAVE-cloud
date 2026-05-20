import { create } from "zustand";
<<<<<<< Updated upstream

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
=======
import type { ChatMessage } from "@/types/workflow";

type ChatState = {
  messages: ChatMessage[];
  addMessage: (message: ChatMessage) => void;
  updateLastMessage: (id: string, updates: Partial<ChatMessage>) => void;
  clearMessages: () => void;
};

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  addMessage: (message) => set((s) => ({ messages: [...s.messages, message] })),
  updateLastMessage: (id, updates) =>
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? { ...m, ...updates } : m)),
    })),
>>>>>>> Stashed changes
  clearMessages: () => set({ messages: [] }),
}));
