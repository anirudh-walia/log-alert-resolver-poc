import type { PlatformConfig, AgentProvider } from "./types.js";
import { createOpenRouterProvider, createMockProvider } from "./openrouter.js";
import { groqProvider, ollamaProvider, cursorProvider } from "./stubs.js";
import { getEnvOptional } from "../config/loadPlatformConfig.js";

export function createAgentProvider(config: PlatformConfig): AgentProvider {
  const provider = process.env.AGENT_PROVIDER ?? config.agents.provider;

  if (provider === "mock") {
    return createMockProvider();
  }

  if (provider === "openrouter") {
    const apiKey = getEnvOptional(config.agents.apiKeyEnv);
    if (!apiKey) {
      console.warn(
        `[agents] ${config.agents.apiKeyEnv} not set — falling back to mock provider`,
      );
      return createMockProvider();
    }
    const model = process.env.LLM_MODEL ?? config.agents.model;
    return createOpenRouterProvider(apiKey, model);
  }

  if (provider === "groq") return groqProvider;
  if (provider === "ollama") return ollamaProvider;
  if (provider === "cursor") return cursorProvider;

  throw new Error(`Unsupported agent provider: ${provider}`);
}
