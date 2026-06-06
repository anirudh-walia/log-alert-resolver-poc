import type { ParsedAlert, CodeContext } from "../agents/types.js";

export function buildRootCausePrompt(
  alert: ParsedAlert,
  codeContext: CodeContext,
  hints: string[],
): string {
  const hintsBlock = hints.length ? `\nTeam hints:\n${hints.map((h) => `- ${h}`).join("\n")}` : "";
  const snippets = codeContext.snippets
    .map((s) => `### ${s.file}\n\`\`\`\n${s.content}\n\`\`\``)
    .join("\n\n");

  return `You are a senior engineer performing incident root cause analysis.

Analyze the production alert and code context below. Return ONLY valid JSON matching this schema:
{
  "summary": "one-line summary",
  "rootCause": "detailed explanation",
  "affectedFiles": [{ "path": "file", "lines": "optional line range", "reason": "why relevant" }],
  "evidence": ["bullet evidence"],
  "confidence": "low" | "medium" | "high"
}

## Alert
- Title: ${alert.title}
- Service: ${alert.service}
- Summary: ${alert.summary}
- Description: ${alert.description}
- Labels: ${JSON.stringify(alert.labels)}
${hintsBlock}

## Code search terms used
${codeContext.searchTerms.join(", ")}

## Relevant code snippets
${snippets || "No snippets found — infer from alert text."}

Return JSON only, no markdown fences.`;
}

export function buildFixPrompt(
  alert: ParsedAlert,
  codeContext: CodeContext,
  rootCauseJson: string,
  hints: string[],
): string {
  const hintsBlock = hints.length ? `\nTeam hints:\n${hints.map((h) => `- ${h}`).join("\n")}` : "";
  const snippets = codeContext.snippets
    .map((s) => `### ${s.file}\n\`\`\`\n${s.content}\n\`\`\``)
    .join("\n\n");

  return `You are a senior engineer proposing a minimal fix for a production incident.

Given the root cause analysis, suggest the smallest correct fix. Return ONLY valid JSON:
{
  "fixSummary": "one-line fix description",
  "proposedChanges": [{
    "file": "path/to/file",
    "description": "what to change",
    "patch": "unified diff patch for this file (optional but preferred)"
  }],
  "testPlan": ["how to verify"],
  "risks": ["potential risks"],
  "estimatedEffort": "trivial" | "small" | "medium" | "large"
}

## Alert
- Summary: ${alert.summary}
- Description: ${alert.description}

## Root cause analysis
${rootCauseJson}
${hintsBlock}

## Code context
${snippets}

For patches, use unified diff format starting with --- and +++ lines.
Return JSON only, no markdown fences.`;
}
