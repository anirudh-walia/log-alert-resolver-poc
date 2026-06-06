import fs from "node:fs";
import path from "node:path";
import type { ParsedAlert, RootCauseReport, FixReport, TriageRecord } from "../agents/types.js";

interface StoredRecord {
  id: string;
  service: string;
  repoUrl: string;
  branch: string;
  alert: ParsedAlert;
  rootCause: RootCauseReport | null;
  fixReport: FixReport | null;
  issueNumber: number | null;
  issueUrl: string | null;
  prNumber: number | null;
  prUrl: string | null;
  createdAt: string;
}

export class TriageStore {
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath.endsWith(".json") ? dbPath : `${dbPath.replace(/\/$/, "")}/triage.json`;
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    if (!fs.existsSync(this.dbPath)) {
      fs.writeFileSync(this.dbPath, JSON.stringify({ records: {} }, null, 2));
    }
  }

  private readAll(): { records: Record<string, StoredRecord> } {
    return JSON.parse(fs.readFileSync(this.dbPath, "utf8")) as {
      records: Record<string, StoredRecord>;
    };
  }

  private writeAll(data: { records: Record<string, StoredRecord> }): void {
    fs.writeFileSync(this.dbPath, JSON.stringify(data, null, 2));
  }

  save(record: {
    id: string;
    service: string;
    repoUrl: string;
    branch: string;
    alert: ParsedAlert;
    rootCause?: RootCauseReport | null;
    fixReport?: FixReport | null;
    issueNumber?: number | null;
    issueUrl?: string | null;
    prNumber?: number | null;
    prUrl?: string | null;
  }): void {
    const data = this.readAll();
    const existing = data.records[record.id];
    data.records[record.id] = {
      id: record.id,
      service: record.service,
      repoUrl: record.repoUrl,
      branch: record.branch,
      alert: record.alert,
      rootCause: record.rootCause ?? existing?.rootCause ?? null,
      fixReport: record.fixReport ?? existing?.fixReport ?? null,
      issueNumber: record.issueNumber ?? existing?.issueNumber ?? null,
      issueUrl: record.issueUrl ?? existing?.issueUrl ?? null,
      prNumber: record.prNumber ?? existing?.prNumber ?? null,
      prUrl: record.prUrl ?? existing?.prUrl ?? null,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    this.writeAll(data);
  }

  get(id: string): TriageRecord | null {
    const data = this.readAll();
    const row = data.records[id];
    if (!row) return null;
    return {
      id: row.id,
      service: row.service,
      repoUrl: row.repoUrl,
      branch: row.branch,
      alert: row.alert,
      rootCause: row.rootCause,
      fixReport: row.fixReport,
      issueNumber: row.issueNumber,
      issueUrl: row.issueUrl,
      prNumber: row.prNumber,
      prUrl: row.prUrl,
      createdAt: row.createdAt,
    };
  }

  updateIssue(id: string, issueNumber: number, issueUrl: string): void {
    const data = this.readAll();
    const row = data.records[id];
    if (!row) return;
    row.issueNumber = issueNumber;
    row.issueUrl = issueUrl;
    this.writeAll(data);
  }

  updatePr(id: string, prNumber: number, prUrl: string): void {
    const data = this.readAll();
    const row = data.records[id];
    if (!row) return;
    row.prNumber = prNumber;
    row.prUrl = prUrl;
    this.writeAll(data);
  }
}
