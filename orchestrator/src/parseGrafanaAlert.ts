import type { ParsedAlert } from "./agents/types.js";

interface GrafanaAlert {
  status: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
  fingerprint?: string;
  generatorURL?: string;
}

interface GrafanaWebhookPayload {
  status: string;
  title?: string;
  commonLabels?: Record<string, string>;
  commonAnnotations?: Record<string, string>;
  alerts?: GrafanaAlert[];
}

export function parseGrafanaAlert(payload: GrafanaWebhookPayload): ParsedAlert | null {
  if (payload.status !== "firing") {
    return null;
  }

  const alert = payload.alerts?.[0];
  const labels = { ...payload.commonLabels, ...alert?.labels };
  const annotations = { ...payload.commonAnnotations, ...alert?.annotations };

  const service = labels.service ?? labels.app ?? labels.job;
  if (!service) {
    throw new Error("Alert missing required label: service (or app/job)");
  }

  return {
    status: payload.status,
    service,
    title: payload.title ?? annotations.summary ?? "Grafana alert",
    summary: annotations.summary ?? payload.title ?? "Unknown alert",
    description: annotations.description ?? annotations.message ?? "",
    fingerprint: alert?.fingerprint ?? labels.alertname ?? "unknown",
    generatorUrl: alert?.generatorURL,
    labels,
    raw: payload,
  };
}

export type { GrafanaWebhookPayload };
