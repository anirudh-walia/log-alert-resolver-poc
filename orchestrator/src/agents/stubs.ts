import type { AgentProvider } from "./types.js";

function notImplemented(name: string): AgentProvider {
  return {
    analyzeRootCause: async () => {
      throw new Error(`${name} provider not implemented — use openrouter or mock`);
    },
    suggestFix: async () => {
      throw new Error(`${name} provider not implemented — use openrouter or mock`);
    },
  };
}

export const groqProvider = notImplemented("groq");
export const ollamaProvider = notImplemented("ollama");
export const cursorProvider = notImplemented("cursor");
