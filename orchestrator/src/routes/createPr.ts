import { Router } from "express";
import { Octokit } from "@octokit/rest";
import type { PlatformConfig } from "../agents/types.js";
import type { TriageStore } from "../store/triageStore.js";
import { getEnvOptional } from "../config/loadPlatformConfig.js";
import { verifyTriageToken } from "../signing.js";
import { createDraftPrFromTriage } from "../createPr.js";

export function createCreatePrRouter(config: PlatformConfig, store: TriageStore): Router {
  const router = Router();

  router.get("/:id/create-pr", async (req, res) => {
    const { id } = req.params;
    const token = req.query.token as string | undefined;

    if (!token || !verifyTriageToken(id, token, config)) {
      res.status(401).send("Invalid or expired token");
      return;
    }

    const record = store.get(id);
    if (!record) {
      res.status(404).send("Triage record not found");
      return;
    }

    if (record.prUrl) {
      res.redirect(record.prUrl);
      return;
    }

    const githubToken = getEnvOptional(config.github.tokenEnv);
    if (!githubToken) {
      res.status(503).send("GITHUB_TOKEN not configured");
      return;
    }

    try {
      const octokit = new Octokit({ auth: githubToken });
      const { prNumber, prUrl } = await createDraftPrFromTriage(octokit, record);
      store.updatePr(id, prNumber, prUrl);
      res.redirect(prUrl);
    } catch (err) {
      console.error("[create-pr]", err);
      res.status(500).send(err instanceof Error ? err.message : String(err));
    }
  });

  router.get("/:id", (req, res) => {
    const record = store.get(req.params.id);
    if (!record) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(record);
  });

  return router;
}
