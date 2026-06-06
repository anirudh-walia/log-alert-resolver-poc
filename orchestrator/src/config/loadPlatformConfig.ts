import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";
import type { PlatformConfig } from "../agents/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function loadPlatformConfig(configPath?: string): PlatformConfig {
  const resolved =
    configPath ??
    process.env.PLATFORM_CONFIG ??
    path.join(__dirname, "..", "..", "config.yaml");

  const raw = fs.readFileSync(resolved, "utf8");
  return yaml.load(raw) as PlatformConfig;
}

export function getEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function getEnvOptional(name: string): string | undefined {
  return process.env[name];
}
