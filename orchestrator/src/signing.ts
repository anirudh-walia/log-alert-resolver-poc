import jwt from "jsonwebtoken";
import type { PlatformConfig } from "./agents/types.js";
import { getEnvOptional } from "./config/loadPlatformConfig.js";

export function signTriageToken(
  triageId: string,
  config: PlatformConfig,
): string {
  const secret =
    getEnvOptional(config.signing.secretEnv) ?? "dev-signing-secret-change-me";
  return jwt.sign({ triageId, purpose: "create-pr" }, secret, {
    expiresIn: `${config.signing.tokenExpiryDays}d`,
  });
}

export function verifyTriageToken(
  triageId: string,
  token: string,
  config: PlatformConfig,
): boolean {
  const secret =
    getEnvOptional(config.signing.secretEnv) ?? "dev-signing-secret-change-me";
  try {
    const payload = jwt.verify(token, secret) as { triageId?: string; purpose?: string };
    return payload.triageId === triageId && payload.purpose === "create-pr";
  } catch {
    return false;
  }
}

export function buildCreatePrUrl(
  publicUrl: string,
  triageId: string,
  token: string,
): string {
  const base = publicUrl.replace(/\/$/, "");
  return `${base}/triage/${triageId}/create-pr?token=${encodeURIComponent(token)}`;
}
