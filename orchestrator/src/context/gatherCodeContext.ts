import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { simpleGit } from "simple-git";
import type { ParsedAlert, CodeContext, RepoConfig } from "../agents/types.js";

const MAX_SNIPPET_CHARS = 8000;
const MAX_MATCHES = 20;

export async function cloneRepo(
  repoUrl: string,
  branch: string,
  triageId: string,
): Promise<string> {
  const target = path.join(os.tmpdir(), `triage-${triageId}`);
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }

  if (repoUrl.startsWith("file://")) {
    const source = repoUrl.replace("file://", "");
    fs.cpSync(source, target, { recursive: true, filter: (src) => !src.includes(".git") });
    return target;
  }

  const localOverride = process.env.LOCAL_REPO_PATH;
  if (localOverride && fs.existsSync(localOverride)) {
    fs.cpSync(localOverride, target, { recursive: true, filter: (src) => !src.includes(".git") });
    return target;
  }

  fs.mkdirSync(target, { recursive: true });

  const token = process.env.GITHUB_TOKEN;
  let cloneUrl = repoUrl;
  if (token && repoUrl.startsWith("https://github.com/")) {
    cloneUrl = repoUrl.replace("https://", `https://x-access-token:${token}@`);
  }

  await simpleGit().clone(cloneUrl, target, ["--depth", "1", "--branch", branch]);
  return target;
}

function extractSearchTerms(alert: ParsedAlert): string[] {
  const terms = new Set<string>();

  const text = `${alert.summary} ${alert.description} ${JSON.stringify(alert.labels)}`;
  const patterns = [
    /([A-Z][a-zA-Z]+Error)/g,
    /\/api\/[\w/-]+/g,
    /demo-app\/src\/[\w./-]+/g,
    /[\w.]+\.(ts|js|py|go)/g,
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      terms.add(match[0]);
    }
  }

  if (alert.labels.exception) terms.add(alert.labels.exception);
  if (alert.labels.endpoint) terms.add(alert.labels.endpoint);

  terms.add("ERROR");
  terms.add("logError");

  return [...terms].slice(0, 12);
}

function walkFiles(dir: string, repoConfig: RepoConfig, files: string[] = []): string[] {
  if (!fs.existsSync(dir)) return files;

  const ignore = new Set(repoConfig.ignorePaths ?? ["node_modules", ".git", "dist", ".next"]);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(dir, full);
    if ([...ignore].some((i) => rel.includes(i.replace(/\/$/, "")))) continue;
    if (entry.isDirectory()) {
      walkFiles(full, repoConfig, files);
    } else if (/\.(ts|js|tsx|jsx|py|go|rs)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

function searchInRepo(
  repoPath: string,
  terms: string[],
  repoConfig: RepoConfig,
): Array<{ file: string; line: number; text: string }> {
  const searchRoots = (repoConfig.searchPaths ?? ["."]).map((p) =>
    path.join(repoPath, p.replace(/^\.\//, "")),
  );

  const matches: Array<{ file: string; line: number; text: string }> = [];

  for (const root of searchRoots) {
    const files = walkFiles(root, repoConfig);
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const lines = content.split("\n");
      lines.forEach((line, idx) => {
        if (terms.some((t) => line.includes(t))) {
          matches.push({
            file: path.relative(repoPath, file),
            line: idx + 1,
            text: line.trim(),
          });
        }
      });
    }
  }

  return matches.slice(0, MAX_MATCHES);
}

function buildSnippets(
  repoPath: string,
  matches: Array<{ file: string; line: number; text: string }>,
): Array<{ file: string; content: string }> {
  const seen = new Set<string>();
  const snippets: Array<{ file: string; content: string }> = [];
  let totalChars = 0;

  for (const match of matches) {
    if (seen.has(match.file)) continue;
    seen.add(match.file);

    const fullPath = path.join(repoPath, match.file);
    if (!fs.existsSync(fullPath)) continue;

    const content = fs.readFileSync(fullPath, "utf8");
    if (totalChars + content.length > MAX_SNIPPET_CHARS) {
      snippets.push({
        file: match.file,
        content: content.slice(0, MAX_SNIPPET_CHARS - totalChars),
      });
      break;
    }

    snippets.push({ file: match.file, content });
    totalChars += content.length;
  }

  return snippets;
}

export function gatherCodeContext(
  repoPath: string,
  repoUrl: string,
  ref: string,
  alert: ParsedAlert,
  repoConfig: RepoConfig,
): CodeContext {
  const searchTerms = extractSearchTerms(alert);
  const matches = searchInRepo(repoPath, searchTerms, repoConfig);
  const snippets = buildSnippets(repoPath, matches);

  return {
    repoPath,
    repoUrl,
    ref,
    matches,
    snippets,
    searchTerms,
  };
}

export async function prepareRepoContext(
  repoUrl: string,
  branch: string,
  triageId: string,
  alert: ParsedAlert,
  repoConfig: RepoConfig,
): Promise<CodeContext> {
  const repoPath = await cloneRepo(repoUrl, branch, triageId);
  return gatherCodeContext(repoPath, repoUrl, branch, alert, repoConfig);
}
