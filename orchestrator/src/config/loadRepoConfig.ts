import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import type { RepoConfig } from "../agents/types.js";

export function loadRepoConfig(repoPath: string): RepoConfig {
  const configPath = path.join(repoPath, ".triage", "config.yaml");
  if (!fs.existsSync(configPath)) {
    return {};
  }
  const raw = fs.readFileSync(configPath, "utf8");
  return yaml.load(raw) as RepoConfig;
}
