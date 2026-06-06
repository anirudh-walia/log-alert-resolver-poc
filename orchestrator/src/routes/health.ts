import { Router } from "express";

export function createHealthRouter(): Router {
  const router = Router();
  router.get("/", (_req, res) => {
    res.json({ status: "ok", service: "log-alert-orchestrator" });
  });
  return router;
}
