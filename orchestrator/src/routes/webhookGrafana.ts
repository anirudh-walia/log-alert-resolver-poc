import { Router } from "express";
import type { PipelineDeps } from "../pipeline.js";
import { runTriagePipeline } from "../pipeline.js";
import type { GrafanaWebhookPayload } from "../parseGrafanaAlert.js";

export function createWebhookRouter(deps: PipelineDeps): Router {
  const router = Router();

  router.post("/grafana", async (req, res) => {
    try {
      const result = await runTriagePipeline(req.body as GrafanaWebhookPayload, deps);
      if (result.skipped) {
        res.json({ ok: true, skipped: true, reason: "non-firing alert" });
        return;
      }
      res.json({ ok: true, triageId: result.triageId, issueUrl: result.issueUrl });
    } catch (err) {
      console.error("[webhook/grafana]", err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  return router;
}
