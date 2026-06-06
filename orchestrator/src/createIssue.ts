import { Octokit } from "@octokit/rest";
import type {
  ParsedAlert,
  RootCauseReport,
  FixReport,
  ServiceConfig,
} from "./agents/types.js";
import { buildCreatePrUrl } from "./signing.js";

function parseRepoUrl(repoUrl: string): { owner: string; repo: string } {
  const match = repoUrl.match(/github\.com[/:]([^/]+)\/([^/.]+)/);
  if (!match) {
    throw new Error(`Invalid GitHub repo URL: ${repoUrl}`);
  }
  return { owner: match[1], repo: match[2] };
}

function formatRootCause(report: RootCauseReport | null): string {
  if (!report) return "_Root cause analysis unavailable._";
  const files = report.affectedFiles
    .map((f) => `- \`${f.path}\`${f.lines ? ` (${f.lines})` : ""}: ${f.reason}`)
    .join("\n");
  const evidence = report.evidence.map((e) => `- ${e}`).join("\n");
  return `**Summary:** ${report.summary}

**Root cause:** ${report.rootCause}

**Confidence:** ${report.confidence}

**Affected files:**
${files || "_None identified_"}

**Evidence:**
${evidence || "_None_"}`;
}

function formatFix(report: FixReport | null): string {
  if (!report) return "_Fix suggestion unavailable._";
  const changes = report.proposedChanges
    .map(
      (c) =>
        `### \`${c.file}\`\n${c.description}${c.patch ? `\n\n<details><summary>Patch</summary>\n\n\`\`\`diff\n${c.patch}\n\`\`\`\n</details>` : ""}`,
    )
    .join("\n\n");
  const tests = report.testPlan.map((t) => `- ${t}`).join("\n");
  const risks = report.risks.map((r) => `- ${r}`).join("\n");
  return `**Fix summary:** ${report.fixSummary}

**Estimated effort:** ${report.estimatedEffort}

${changes || "_No changes proposed_"}

**Test plan:**
${tests || "_None_"}

**Risks:**
${risks || "_None_"}`;
}

export async function createTriageIssue(options: {
  octokit: Octokit;
  repoUrl: string;
  serviceConfig: ServiceConfig;
  alert: ParsedAlert;
  rootCause: RootCauseReport | null;
  fixReport: FixReport | null;
  createPrUrl: string;
  degraded?: boolean;
  errorMessage?: string;
}): Promise<{ issueNumber: number; issueUrl: string }> {
  const { owner, repo } = parseRepoUrl(options.repoUrl);
  const title = options.degraded
    ? `[Auto-Triage Failed] ${options.alert.title}`
    : `[Auto-Triage] ${options.alert.summary}`;

  const body = `## Alert

| Field | Value |
|---|---|
| Service | \`${options.alert.service}\` |
| Status | \`${options.alert.status}\` |
| Fingerprint | \`${options.alert.fingerprint}\` |
| Summary | ${options.alert.summary} |

${options.alert.description ? `**Description:** ${options.alert.description}\n` : ""}
${options.alert.generatorUrl ? `[View alert rule](${options.alert.generatorUrl})\n` : ""}

---

## Root Cause Analysis

${formatRootCause(options.rootCause)}

---

## Suggested Fix

${formatFix(options.fixReport)}

${options.degraded ? `\n---\n\n> **Degraded triage:** ${options.errorMessage}\n` : ""}

---

## Actions

${options.fixReport && !options.degraded ? `[![Create Draft PR](https://img.shields.io/badge/Create_Draft_PR-Click_Here-blue?style=for-the-badge)](${options.createPrUrl})` : "_Create PR unavailable — triage incomplete._"}

---
_Automated triage by Log Alert Resolver POC_`;

  const issue = await options.octokit.issues.create({
    owner,
    repo,
    title,
    body,
    labels: options.serviceConfig.issueLabels,
    assignees: options.serviceConfig.assignees.length
      ? options.serviceConfig.assignees
      : undefined,
  });

  return {
    issueNumber: issue.data.number,
    issueUrl: issue.data.html_url ?? `${options.repoUrl}/issues/${issue.data.number}`,
  };
}

export async function commentOnIssue(
  octokit: Octokit,
  repoUrl: string,
  issueNumber: number,
  body: string,
): Promise<void> {
  const { owner, repo } = parseRepoUrl(repoUrl);
  await octokit.issues.createComment({ owner, repo, issue_number: issueNumber, body });
}

export { parseRepoUrl };
