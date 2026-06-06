import crypto from "node:crypto";
import { Octokit } from "@octokit/rest";
import type { PlatformConfig } from "./agents/types.js";
import { createAgentProvider } from "./agents/factory.js";
import { loadRepoConfig } from "./config/loadRepoConfig.js";
import { getEnvOptional } from "./config/loadPlatformConfig.js";
import { prepareRepoContext, cloneRepo } from "./context/gatherCodeContext.js";
import { parseGrafanaAlert, type GrafanaWebhookPayload } from "./parseGrafanaAlert.js";
import { createTriageIssue } from "./createIssue.js";
import { signTriageToken, buildCreatePrUrl } from "./signing.js";
import { TriageStore } from "./store/triageStore.js";

export interface PipelineDeps {
  config: PlatformConfig;
  store: TriageStore;
}

export async function runTriagePipeline(
  payload: GrafanaWebhookPayload,
  deps: PipelineDeps,
): Promise<{ triageId: string; issueUrl: string | null; skipped: boolean }> {
  const alert = parseGrafanaAlert(payload);
  if (!alert) {
    return { triageId: "", issueUrl: null, skipped: true };
  }

  const serviceConfig = deps.config.services[alert.service];
  if (!serviceConfig) {
    throw new Error(`Unknown service "${alert.service}" — add it to orchestrator/config.yaml`);
  }

  const triageId = crypto.randomUUID();
  const branch = serviceConfig.defaultBranch;
  const token = getEnvOptional(deps.config.github.tokenEnv);

  let rootCause = null;
  let fixReport = null;
  let errorMessage: string | undefined;
  let degraded = false;

  try {
    const repoPath = await cloneRepo(serviceConfig.repo, branch, triageId);
    const repoConfig = loadRepoConfig(repoPath);
    const codeContext = await prepareRepoContext(
      serviceConfig.repo,
      branch,
      triageId,
      alert,
      repoConfig,
    );

    const provider = createAgentProvider(deps.config);
    const hints = repoConfig.hints ?? [];

    rootCause = await provider.analyzeRootCause({
      alert,
      codeContext,
      repoUrl: serviceConfig.repo,
      hints,
    });

    fixReport = await provider.suggestFix({
      alert,
      codeContext,
      rootCause,
      hints,
    });
  } catch (err) {
    degraded = true;
    errorMessage = err instanceof Error ? err.message : String(err);
    console.error("[pipeline] triage error:", errorMessage);
  }

  const signToken = signTriageToken(triageId, deps.config);
  const createPrUrl = buildCreatePrUrl(deps.config.server.publicUrl, triageId, signToken);

  deps.store.save({
    id: triageId,
    service: alert.service,
    repoUrl: serviceConfig.repo,
    branch,
    alert,
    rootCause,
    fixReport,
  });

  let issueUrl: string | null = null;
  let issueNumber: number | null = null;

  if (token) {
    const octokit = new Octokit({ auth: token });
    const issue = await createTriageIssue({
      octokit,
      repoUrl: serviceConfig.repo,
      serviceConfig,
      alert,
      rootCause,
      fixReport,
      createPrUrl,
      degraded,
      errorMessage,
    });
    issueUrl = issue.issueUrl;
    issueNumber = issue.issueNumber;
    deps.store.updateIssue(triageId, issueNumber, issueUrl);
  } else {
    console.warn("[pipeline] GITHUB_TOKEN not set — skipping issue creation");
  }

  return { triageId, issueUrl, skipped: false };
}
