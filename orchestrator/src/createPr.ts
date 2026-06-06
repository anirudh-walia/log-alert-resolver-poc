import fs from "node:fs";
import path from "node:path";
import { Octokit } from "@octokit/rest";
import { simpleGit } from "simple-git";
import type { FixReport, TriageRecord } from "./agents/types.js";
import { cloneRepo } from "./context/gatherCodeContext.js";
import { commentOnIssue, parseRepoUrl } from "./createIssue.js";

function applyPatchToFile(filePath: string, patch: string): void {
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split("\n");
  const patchLines = patch.split("\n");
  const hunks: Array<{ oldStart: number; oldCount: number; newLines: string[] }> = [];

  let i = 0;
  while (i < patchLines.length) {
    const line = patchLines[i];
    const hunkMatch = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (hunkMatch) {
      const oldStart = parseInt(hunkMatch[1], 10);
      const hunkLines: string[] = [];
      i++;
      while (i < patchLines.length && !patchLines[i].startsWith("@@")) {
        hunkLines.push(patchLines[i]);
        i++;
      }
      hunks.push({ oldStart, oldCount: hunkLines.length, newLines: hunkLines });
    } else {
      i++;
    }
  }

  if (hunks.length === 0) {
    throw new Error("Could not parse patch — no hunks found");
  }

  let result = [...lines];
  let offset = 0;

  for (const hunk of hunks) {
    const startIdx = hunk.oldStart - 1 + offset;
    let removeCount = 0;
    const insertLines: string[] = [];

    for (const hunkLine of hunk.newLines) {
      if (hunkLine.startsWith("-")) {
        removeCount++;
      } else if (hunkLine.startsWith("+")) {
        insertLines.push(hunkLine.slice(1));
      } else if (hunkLine.startsWith(" ")) {
        removeCount++;
        insertLines.push(hunkLine.slice(1));
      }
    }

    result.splice(startIdx, removeCount, ...insertLines);
    offset += insertLines.length - removeCount;
  }

  fs.writeFileSync(filePath, result.join("\n"));
}

function applyFixReport(repoPath: string, fixReport: FixReport): string[] {
  const changed: string[] = [];

  for (const change of fixReport.proposedChanges) {
    const filePath = path.join(repoPath, change.file);
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found for patch: ${change.file}`);
    }

    if (change.patch) {
      applyPatchToFile(filePath, change.patch);
    } else {
      throw new Error(`No patch provided for ${change.file}`);
    }
    changed.push(change.file);
  }

  return changed;
}

export async function createDraftPrFromTriage(
  octokit: Octokit,
  record: TriageRecord,
): Promise<{ prNumber: number; prUrl: string }> {
  if (record.prUrl && record.prNumber) {
    return { prNumber: record.prNumber, prUrl: record.prUrl };
  }

  if (!record.fixReport) {
    throw new Error("No fix report available for this triage");
  }

  const triageId = record.id;
  const repoPath = await cloneRepo(record.repoUrl, record.branch, `${triageId}-pr`);
  const git = simpleGit(repoPath);

  await git.checkoutLocalBranch(`auto-triage/${triageId.slice(0, 8)}`);

  const changedFiles = applyFixReport(repoPath, record.fixReport);
  if (changedFiles.length === 0) {
    throw new Error("No files changed from fix report");
  }

  await git.add(changedFiles);
  await git.commit(`fix: auto-triage ${record.alert.summary.slice(0, 72)}`);

  const { owner, repo } = parseRepoUrl(record.repoUrl);
  const branchName = (await git.revparse(["--abbrev-ref", "HEAD"])).trim();

  const token = process.env.GITHUB_TOKEN;
  if (token) {
    const remote = record.repoUrl.startsWith("https://")
      ? record.repoUrl.replace("https://", `https://x-access-token:${token}@`)
      : record.repoUrl;
    await git.addRemote("origin-auth", remote).catch(() => undefined);
    try {
      await git.push(["-u", "origin-auth", branchName]);
    } catch {
      await git.push(["-u", "origin", branchName]);
    }
  } else {
    await git.push(["-u", "origin", branchName]);
  }

  const prBody = `## Auto-triage fix

This draft PR was created from automated incident triage.

**Alert:** ${record.alert.summary}

**Fix summary:** ${record.fixReport.fixSummary}

**Triage ID:** \`${record.id}\`

---
Please review carefully before merging.`;

  const pr = await octokit.pulls.create({
    owner,
    repo,
    title: `fix: ${record.fixReport.fixSummary.slice(0, 60)}`,
    head: branchName,
    base: record.branch,
    body: prBody,
    draft: true,
  });

  const prUrl = pr.data.html_url ?? `https://github.com/${owner}/${repo}/pull/${pr.data.number}`;

  if (record.issueNumber) {
    await commentOnIssue(
      octokit,
      record.repoUrl,
      record.issueNumber,
      `Draft PR #${pr.data.number} created — [review before merging](${prUrl})`,
    );
  }

  return { prNumber: pr.data.number, prUrl };
}
