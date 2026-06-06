import express from "express";
import { loadPlatformConfig } from "./config/loadPlatformConfig.js";
import { TriageStore } from "./store/triageStore.js";
import { createWebhookRouter } from "./routes/webhookGrafana.js";
import { createCreatePrRouter } from "./routes/createPr.js";
import { createHealthRouter } from "./routes/health.js";

const config = loadPlatformConfig();
const store = new TriageStore(config.store.dbPath);
const deps = { config, store };

const app = express();
app.use(express.json({ limit: "1mb" }));

app.use("/health", createHealthRouter());
app.use("/webhook", createWebhookRouter(deps));
app.use("/triage", createCreatePrRouter(config, store));

const port = process.env.PORT ?? config.server.port;
app.listen(port, () => {
  console.log(
    JSON.stringify({
      level: "INFO",
      service: "log-alert-orchestrator",
      message: `Listening on ${port}`,
      publicUrl: config.server.publicUrl,
    }),
  );
});
