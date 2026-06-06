import {
  RootCauseReportSchema,
  FixReportSchema,
  type AgentProvider,
  type RootCauseInput,
  type FixInput,
  type RootCauseReport,
  type FixReport,
} from "./types.js";
import { buildRootCausePrompt, buildFixPrompt } from "../prompts/index.js";

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("No JSON object found in LLM response");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

async function chat(apiKey: string, model: string, prompt: string): Promise<string> {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://github.com/log-alert-resolver-poc",
      "X-Title": "Log Alert Resolver POC",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: "You are an expert SRE. Always respond with valid JSON only.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenRouter API error ${response.status}: ${body}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Empty response from OpenRouter");
  }
  return content;
}

async function parseWithRetry<T>(
  call: () => Promise<string>,
  schema: { parse: (v: unknown) => T },
): Promise<T> {
  let lastText = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    lastText = await call();
    try {
      return schema.parse(extractJson(lastText));
    } catch (err) {
      if (attempt === 1) {
        throw new Error(
          `Failed to parse LLM JSON: ${err instanceof Error ? err.message : String(err)}\nResponse: ${lastText.slice(0, 500)}`,
        );
      }
    }
  }
  throw new Error("Unreachable");
}

export function createOpenRouterProvider(apiKey: string, model: string): AgentProvider {
  return {
    async analyzeRootCause(input: RootCauseInput): Promise<RootCauseReport> {
      const prompt = buildRootCausePrompt(input.alert, input.codeContext, input.hints);
      return parseWithRetry(() => chat(apiKey, model, prompt), RootCauseReportSchema);
    },

    async suggestFix(input: FixInput): Promise<FixReport> {
      const prompt = buildFixPrompt(
        input.alert,
        input.codeContext,
        JSON.stringify(input.rootCause, null, 2),
        input.hints,
      );
      return parseWithRetry(() => chat(apiKey, model, prompt), FixReportSchema);
    },
  };
}

export function createMockProvider(): AgentProvider {
  return {
    async analyzeRootCause(input: RootCauseInput): Promise<RootCauseReport> {
      const file =
        input.codeContext.snippets[0]?.file ?? "demo-app/src/routes/users.ts";
      return {
        summary: `Unhandled error in ${input.alert.service}: ${input.alert.summary}`,
        rootCause:
          "The users route does not validate empty or missing user IDs before calling findUser, causing TypeError when accessing user.name on undefined.",
        affectedFiles: [
          {
            path: file,
            lines: "10-20",
            reason: "Missing validation before user lookup",
          },
        ],
        evidence: [
          input.alert.description || input.alert.summary,
          ...input.codeContext.matches.slice(0, 3).map((m) => `${m.file}:${m.line} ${m.text}`),
        ],
        confidence: "high",
      };
    },

    async suggestFix(input: FixInput): Promise<FixReport> {
      return {
        fixSummary: "Validate user ID before lookup and return 400 for invalid IDs",
        proposedChanges: [
          {
            file: "demo-app/src/routes/users.js",
            description: "Add validation for empty/missing user id and return 404 when user not found",
            patch: `--- a/demo-app/src/routes/users.js
+++ b/demo-app/src/routes/users.js
@@ -8,14 +8,20 @@ router.get("/:id", (req, res) => {
   const requestId = req.headers["x-request-id"] ?? crypto.randomUUID();
   const { id } = req.params;
 
-  // Bug: empty or whitespace id is not validated before use
+  if (!id || !id.trim()) {
+    return res.status(400).json({ error: "User id is required", requestId });
+  }
+
   const userId = id.trim();
   const user = findUser(userId);
 
   if (!user) {
-    const err = new TypeError(\`Cannot read properties of undefined (reading 'name')\`);
-    logError(err, {
-      requestId,
-      endpoint: \`/api/users/\${id}\`,
-      userId,
-    });
-    return res.status(500).json({ error: "Internal server error", requestId });
+    return res.status(404).json({ error: "User not found", requestId });
   }
 
   res.json({ id: user.id, name: user.name, requestId });
`,
          },
        ],
        testPlan: [
          "GET /api/users/ with empty id returns 400",
          "GET /api/users/999 returns 404",
          "GET /api/users/1 returns 200",
        ],
        risks: ["Clients expecting 500 may need to handle 400/404"],
        estimatedEffort: "small",
      };
    },
  };
}
