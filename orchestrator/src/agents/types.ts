import { z } from "zod";

export const RootCauseReportSchema = z.object({
  summary: z.string(),
  rootCause: z.string(),
  affectedFiles: z.array(
    z.object({
      path: z.string(),
      lines: z.string().optional(),
      reason: z.string(),
    }),
  ),
  evidence: z.array(z.string()),
  confidence: z.enum(["low", "medium", "high"]),
});

export const FixReportSchema = z.object({
  fixSummary: z.string(),
  proposedChanges: z.array(
    z.object({
      file: z.string(),
      description: z.string(),
      patch: z.string().optional(),
    }),
  ),
  testPlan: z.array(z.string()),
  risks: z.array(z.string()),
  estimatedEffort: z.enum(["trivial", "small", "medium", "large"]),
});

export type RootCauseReport = z.infer<typeof RootCauseReportSchema>;
export type FixReport = z.infer<typeof FixReportSchema>;

export interface ParsedAlert {
  status: string;
  service: string;
  title: string;
  summary: string;
  description: string;
  fingerprint: string;
  generatorUrl?: string;
  labels: Record<string, string>;
  raw: unknown;
}

export interface CodeContext {
  repoPath: string;
  repoUrl: string;
  ref: string;
  matches: Array<{ file: string; line: number; text: string }>;
  snippets: Array<{ file: string; content: string }>;
  searchTerms: string[];
}

export interface RootCauseInput {
  alert: ParsedAlert;
  codeContext: CodeContext;
  repoUrl: string;
  hints: string[];
}

export interface FixInput {
  alert: ParsedAlert;
  codeContext: CodeContext;
  rootCause: RootCauseReport;
  hints: string[];
}

export interface AgentProvider {
  analyzeRootCause(input: RootCauseInput): Promise<RootCauseReport>;
  suggestFix(input: FixInput): Promise<FixReport>;
}

export interface ServiceConfig {
  repo: string;
  defaultBranch: string;
  issueLabels: string[];
  assignees: string[];
}

export interface PlatformConfig {
  server: { port: number; publicUrl: string };
  github: { tokenEnv: string };
  agents: { provider: string; model: string; apiKeyEnv: string };
  services: Record<string, ServiceConfig>;
  webhook: { grafanaSecretEnv: string };
  store: { dbPath: string };
  signing: { secretEnv: string; tokenExpiryDays: number };
}

export interface RepoConfig {
  service?: string;
  searchPaths?: string[];
  ignorePaths?: string[];
  hints?: string[];
  defaultBranch?: string;
}

export interface TriageRecord {
  id: string;
  service: string;
  repoUrl: string;
  branch: string;
  alert: ParsedAlert;
  rootCause: RootCauseReport | null;
  fixReport: FixReport | null;
  issueNumber: number | null;
  issueUrl: string | null;
  prNumber: number | null;
  prUrl: string | null;
  createdAt: string;
}
