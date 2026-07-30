import { create } from "zustand";
import type { WorkflowChoiceInteraction } from "@/api/workflowChat";

export type ChatMessage = {
  id: string;
  sender: "user" | "ai";
  timestamp: number;
  content: string;
  interaction?: WorkflowChoiceInteraction;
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
