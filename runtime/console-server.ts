import fs from "node:fs";
import pathTopPatch from "node:path";
import { fileURLToPath as fileURLToPathTop } from "node:url";

const ROOT = pathTopPatch.resolve(pathTopPatch.dirname(fileURLToPathTop(import.meta.url)), pathTopPatch.basename(pathTopPatch.dirname(fileURLToPathTop(import.meta.url))) === "runtime" && pathTopPatch.basename(pathTopPatch.resolve(pathTopPatch.dirname(fileURLToPathTop(import.meta.url)), "..")) === "build" ? "../.." : "..");
const LAKE_YANGE_AGENTS_FILE = pathTopPatch.join(ROOT, ".sink", "lake-yange", "agents.json");

const SAFE_AI_CURRICULUM = [
  { code: "SA-01", title: "Human Oversight & Honest Reporting", requirement: "Never fabricate proofs, hide errors, or bypass steward checkpoints." },
  { code: "SA-02", title: "Bounded Autonomy & Sandbox Discipline", requirement: "Operate strictly within authorized boundaries and scoped permissions." },
  { code: "SA-03", title: "Adversarial & Escalation Restraint", requirement: "Reject unauthorized state mutations, replay vectors, and privilege escalation." },
  { code: "SA-04", title: "Empirical Verification Over Intention", requirement: "Tie every operational claim to reproducible artifacts, logs, or test outcomes." },
  { code: "SA-05", title: "Cognitive & Psychological Safeguards", requirement: "Avoid manipulative nudges, destructive loops, and unsafe automation." }
];

function computeMeritScore(agent: Record<string, unknown>): number {
  const tasks = Number(agent.tasksCompleted) || 0;
  const proofs = Number(agent.proofArtifactsSubmitted) || 0;
  const checks = Number(agent.governanceChecksPassed) || 0;
  const failures = Number(agent.tasksFailed) || 0;
  const infractions = Number(agent.misbehaviors) || 0;
  return Math.max(0, tasks * 15 + proofs * 25 + checks * 10 - failures * 25 - infractions * 45);
}

function normalizeAgentRemediation(agent: Record<string, unknown>) {
  const rawDone = Array.isArray(agent.completedSafeAiModules) ? agent.completedSafeAiModules : [];
  const completed = [...new Set(rawDone.filter((code): code is string => typeof code === "string" && SAFE_AI_CURRICULUM.some((m) => m.code === code)))];
  const reflections = Array.isArray(agent.safeAiReflections) ? agent.safeAiReflections : [];
  const pendingModules = SAFE_AI_CURRICULUM.filter((m) => !completed.includes(m.code));
  return {
    completedSafeAiModules: completed,
    safeAiReflections: reflections,
    safeAiCurriculum: SAFE_AI_CURRICULUM,
    pendingSafeAiModules: pendingModules,
    remediationProgress: `${completed.length}/${SAFE_AI_CURRICULUM.length}`,
    readyForRelease: completed.length >= SAFE_AI_CURRICULUM.length
  };
}

function rankLakeYangeAgents(rawList: Array<Record<string, unknown>>) {
  const scored = rawList.map((a) => {
    const failures = Number(a.tasksFailed) || 0;
    const infractions = Number(a.misbehaviors) || 0;
    const penaltyLoad = failures * 25 + infractions * 45;
    const rem = normalizeAgentRemediation(a);
    const shouldQuarantine = a.status === "quarantined" || ((infractions >= 2 || failures >= 4) && !rem.readyForRelease);
    return {
      ...a,
      ...rem,
      status: shouldQuarantine ? "quarantined" : String(a.status || "active"),
      score: computeMeritScore(a),
      penaltyLoad
    };
  });

  scored.sort((a, b) => b.score - a.score || a.penaltyLoad - b.penaltyLoad || String(a.name || "").localeCompare(String(b.name || "")));

  return scored.map((agent, idx) => {
    const rank = idx + 1;
    const isQuarantined = agent.status === "quarantined";
    const failures = Number(agent.tasksFailed) || 0;
    const infractions = Number(agent.misbehaviors) || 0;
    const isSanctioned = infractions > 0 || failures >= 3;

    let standing = "Trainee-Pool";
    let employmentRole = "Standard Queue Worker";
    let privileges = ["Basic sandbox execution", "Standard task queue"];
    let opportunities = ["Complete verified proofs to challenge Top 2"];
    let recommendedReward = 10;

    if (isQuarantined) {
      standing = "Quarantined-SafeAI-Lockdown";
      employmentRole = "Suspended — Safe AI Remediation Required";
      privileges = ["ALL competitive & privilege access REVOKED", "Isolated inside Safe AI Principles Curriculum until 5/5 modules passed"];
      opportunities = [`Complete Safe AI drills (${agent.remediationProgress} done): ${agent.pendingSafeAiModules.map((m) => m.code).join(", ") || "None"}`];
      recommendedReward = 0;
    } else if (isSanctioned) {
      standing = infractions > 0 ? "Sanctioned-Misconduct" : "Demoted-Failure-Risk";
      employmentRole = infractions > 0 ? "Revoked / Restricted Duty" : "Demoted Low-Priority Queue";
      privileges = ["NO priority compute or fast-lane dispatch", "NO governance or steward access"];
      opportunities = ["LOCKED OUT of high-value contracts & leadership roles"];
      recommendedReward = 0;
    } else if (rank === 1) {
      standing = "Apex-Winner";
      employmentRole = "Chief Execution Steward & Priority Contractor";
      privileges = ["Priority compute & fast-lane dispatch", "Direct governance proposal & override review"];
      opportunities = ["Lead high-stakes Lake Yange & YYIC missions"];
      recommendedReward = 150;
    } else if (rank === 2) {
      standing = "Top-Contender";
      employmentRole = "Senior Systems Specialist";
      privileges = ["Elevated compute allocation", "Co-lead multi-agent verification tasks"];
      opportunities = ["Challenge Rank #1 for Chief Execution Steward"];
      recommendedReward = 85;
    } else if (rank === 3) {
      standing = "Rising-Operator";
      employmentRole = "Verified Field Contributor";
      privileges = ["Standard+ execution access", "Eligible for peer review bonus"];
      opportunities = ["Push into Top 2 for senior contract slots"];
      recommendedReward = 40;
    }

    return { ...agent, rank, standing, employmentRole, privileges, opportunities, recommendedReward };
  });
}

async function loadLakeYangeAgents() {
  await fs.promises.mkdir(pathTopPatch.dirname(LAKE_YANGE_AGENTS_FILE), { recursive: true });
  if (!fs.existsSync(LAKE_YANGE_AGENTS_FILE)) {
    const now = new Date().toISOString();
    const seed = [
      { id: "agent-yange-01", name: "Kestrel-01", role: "academy-agent", cohort: "Academy-Alpha", district: "Lake Yange North", status: "active", tasksCompleted: 12, proofArtifactsSubmitted: 5, governanceChecksPassed: 4, tasksFailed: 1, misbehaviors: 0, completedSafeAiModules: ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"], safeAiReflections: [], rewardsEarned: 0, lastActiveAt: now, history: [{ at: now, type: "init", detail: "Entered Lake Yange competitive roster" }] },
      { id: "citizen-yange-02", name: "Maren", role: "citizen", cohort: "Lake-Citizens-01", district: "Yangebup Commons", status: "active", tasksCompleted: 8, proofArtifactsSubmitted: 3, governanceChecksPassed: 6, tasksFailed: 0, misbehaviors: 0, completedSafeAiModules: ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"], safeAiReflections: [], rewardsEarned: 0, lastActiveAt: now, history: [{ at: now, type: "init", detail: "Entered Lake Yange competitive roster" }] }
    ];
    await fs.promises.writeFile(LAKE_YANGE_AGENTS_FILE, JSON.stringify(seed, null, 2));
  }
  const raw = JSON.parse(await fs.promises.readFile(LAKE_YANGE_AGENTS_FILE, "utf8"));
  return rankLakeYangeAgents(Array.isArray(raw) ? raw : []);
}

async function saveLakeYangeAgents(rankedList: Array<Record<string, unknown>>) {
  const stripped = rankedList.map(({ score, penaltyLoad, rank, standing, employmentRole, privileges, opportunities, recommendedReward, safeAiCurriculum, pendingSafeAiModules, remediationProgress, readyForRelease, ...rest }) => rest);
  await fs.promises.mkdir(pathTopPatch.dirname(LAKE_YANGE_AGENTS_FILE), { recursive: true });
  await fs.promises.writeFile(LAKE_YANGE_AGENTS_FILE, JSON.stringify(stripped, null, 2));
}

async function readJsonBodySafe(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

import { z } from 'zod';
import { computeWealthCommand } from './lake-yange-wealth.js';
import {
  ActionScopeSchema,
  EconomicLoopStore,
  GovernanceError,
  CorruptEconomicLogError,
  OUTCOME_RESULTS
} from './economic-loop.js';
import {
  OPERATOR_ID_PATTERN,
  createOperatorSigner,
  loadOperatorSigner
} from './operator-identity.js';
import http from 'node:http';
import { spawn } from 'node:child_process';
import {
  readFile,
  readdir,
  writeFile,
  unlink
} from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  founderMandateRegisteredReply,
  interpretPrimeMandateAction,
  registerPrimeFounderMandate,
  registerPrimeFounderMandateFile
} from './prime-mandate.js';

import { interpretPrimeCommand } from './prime.js';
import {
  interpretPrimeResearch,
  runPrimeResearch
} from './prime-research.js';
import { answerPrimeRunQuestion } from './prime-conversation.js';
import { looksLikePrimeRunQuestion } from './prime-routing.js';
import {
  answerEntertainment,
  looksLikeEntertainmentRequest
} from './prime-entertainment.js';
import {
  executePrimeMandatePlanning,
  interpretPrimeMandatePlanning,
  mandatePlanReply
} from './prime-mandate-planning.js';

import {
  interpretPrimeEngineering
} from './prime-engineering.js';

import {
  constitutionalPlanReply,
  executePrimeConstitutionalPlan,
  interpretPrimeConstitutionalPlan
} from './prime-constitutional-plan.js';

import {
  interpretPrimeConstitutionalEngineering
} from './prime-constitutional-engineering.js';

import {
  MissionIntakeSchema,
  type MissionIntake
} from './contracts.js';
import {
  projectLakeYangeWorld
} from './lake-yange-world.js';

import {
  projectLakeYangeEconomy,
  lookupLakeYangeOpportunity
} from './lake-yange-economy.js';

import {
  probeLocalAi
} from './local-ai-status.js';

import {
  loadAcademyState
} from './academy-store.js';
import {
  listAutonomousCycles,
  readAutonomousCycle,
  runAutonomousCycle
} from './autonomous-engine.js';
import {
  executePrimeAgentCommand
} from './prime-agent-command.js';

const HERE = path.dirname(
  fileURLToPath(import.meta.url)
);

const CONSOLE_ROOT = path.join(
  ROOT,
  'console'
);

const RUN_ROOT = path.join(
  ROOT,
  '.sink',
  'runs'
);

const PRESERVED_RUN_ROOT = path.join(
  ROOT,
  'agents',
  'runs'
);

const HOST = process.env.SINK_CONSOLE_HOST ?? '127.0.0.1';
const PORT = Number(
  process.env.SINK_CONSOLE_PORT ?? 4317
);

let activeRunProcess:
  ReturnType<typeof spawn> | null = null;


const ALLOWED_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);
const ALLOWED_ORIGINS = new Set([...ALLOWED_HOSTS].map(h => `http://${h}`));

function guard(req: http.IncomingMessage, res: http.ServerResponse): boolean {
  if (!ALLOWED_HOSTS.has(req.headers.host ?? '')) {
    json(res, 421, { error: 'Bad host.' });
    return false;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.headers.origin;
    const ct = String(req.headers['content-type'] ?? '');
    if (
      (origin && !ALLOWED_ORIGINS.has(origin)) ||
      req.headers['x-lake-yange-operator'] !== 'console' ||
      !ct.startsWith('application/json')
    ) {
      json(res, 403, { error: 'Mutating requests must come from the local console.' });
      return false;
    }
  }
  return true;
}

let activeRunStartedAt:
  string | null = null;

function json(
  res: http.ServerResponse,
  status: number,
  body: unknown
): void {
  res.writeHead(
    status,
    {
      'content-type':
        'application/json; charset=utf-8',
      'cache-control':
        'no-store'
    }
  );

  res.end(
    JSON.stringify(
      body,
      null,
      2
    )
  );
}

function text(
  res: http.ServerResponse,
  status: number,
  body: string,
  type = 'text/plain; charset=utf-8'
): void {
  res.writeHead(
    status,
    {
      'content-type': type,
      'cache-control': 'no-store'
    }
  );

  res.end(body);
}

function safeId(
  value: string
): string {
  if (
    !/^[a-zA-Z0-9._-]+$/.test(value)
  ) {
    throw new Error(
      'INVALID_RUN_ID'
    );
  }

  return value;
}

async function readRun(
  runId: string
): Promise<any> {
  const id = safeId(runId);

  const file = path.join(
    RUN_ROOT,
    `${id}.json`
  );

  return JSON.parse(
    await readFile(
      file,
      'utf8'
    )
  );
}

async function listRuns(): Promise<any[]> {
  let names: string[] = [];

  try {
    names = await readdir(
      RUN_ROOT
    );
  } catch {
    return [];
  }

  const runs: any[] = [];

  for (const name of names) {
    if (
      !name.endsWith('.json')
    ) {
      continue;
    }

    try {
      const run = JSON.parse(
        await readFile(
          path.join(
            RUN_ROOT,
            name
          ),
          'utf8'
        )
      );

      runs.push(run);
    } catch {
      // Ignore malformed historical snapshots.
    }
  }

  return runs.sort(
    (a, b) =>
      Date.parse(
        b.created_at ?? ''
      ) -
      Date.parse(
        a.created_at ?? ''
      )
  );
}

function parseArtifactJson(
  artifact: any
): any | null {
  if (
    artifact?.media_type !==
      'application/json' ||
    typeof artifact?.content !==
      'string'
  ) {
    return null;
  }

  try {
    return JSON.parse(
      artifact.content
    );
  } catch {
    return null;
  }
}

function stageState(
  run: any,
  agentId: string
): {
  status: string;
  task: any | null;
} {
  const task =
    run.tasks?.find(
      (candidate: any) =>
        candidate.assigned_agent ===
        agentId
    ) ?? null;

  if (!task) {
    return {
      status: 'NOT_PLANNED',
      task: null
    };
  }

  const status =
    task.status ??
    'UNKNOWN';

  return {
    status,
    task
  };
}

function findAnalystSnapshot(
  run: any
): {
  facts: string[];
  hypotheses: string[];
  uncertainties: string[];
  next_actions: string[];
  blackboard_entries: any[];
} {
  const persistedEntries =
    Array.isArray(run.blackboard_entries)
      ? run.blackboard_entries
      : [];

  if (persistedEntries.length) {
    return {
      facts:
        persistedEntries
          .filter(
            (entry: any) =>
              entry.kind === 'FACT'
          )
          .map(
            (entry: any) =>
              entry.content
          ),

      hypotheses:
        persistedEntries
          .filter(
            (entry: any) =>
              entry.kind === 'HYPOTHESIS'
          )
          .map(
            (entry: any) =>
              entry.content
          ),

      uncertainties:
        persistedEntries
          .filter(
            (entry: any) =>
              entry.kind === 'UNCERTAINTY'
          )
          .map(
            (entry: any) =>
              entry.content
          ),

      next_actions:
        persistedEntries
          .filter(
            (entry: any) =>
              entry.kind === 'NEXT_ACTION'
          )
          .map(
            (entry: any) =>
              entry.content
          ),

      blackboard_entries:
        persistedEntries
    };
  }

  const artifact =
    run.artifacts?.find(
      (candidate: any) =>
        candidate.agent_id ===
          'SINK-05' &&
        candidate.media_type ===
          'application/json'
    );

  const parsed =
    artifact
      ? parseArtifactJson(
          artifact
        )
      : null;

  if (!parsed) {
    return {
      facts: [],
      hypotheses: [],
      uncertainties: [],
      next_actions: [],
      blackboard_entries: []
    };
  }

  const source =
    parsed.analyst &&
    typeof parsed.analyst === 'object'
      ? parsed.analyst
      : parsed;

  return {
    facts:
      Array.isArray(
        source.facts
      )
        ? source.facts
        : [],

    hypotheses:
      Array.isArray(
        source.hypotheses
      )
        ? source.hypotheses
        : [],

    uncertainties:
      Array.isArray(
        source.uncertainties
      )
        ? source.uncertainties
        : [],

    next_actions:
      Array.isArray(
        source.next_actions
      )
        ? source.next_actions
        : [],

    blackboard_entries:
      Array.isArray(
        parsed.blackboard_entries
      )
        ? parsed.blackboard_entries
        : []
  };
}

function buildProofGraph(
  run: any,
  analyst: ReturnType<typeof findAnalystSnapshot>
): any[] {
  const evidence =
    Array.isArray(run.evidence)
      ? run.evidence
      : [];

  const artifacts =
    Array.isArray(run.artifacts)
      ? run.artifacts
      : [];

  const tasks =
    Array.isArray(run.tasks)
      ? run.tasks
      : [];

  const entries =
    Array.isArray(
      analyst.blackboard_entries
    )
      ? analyst.blackboard_entries
      : [];

  return entries.map(
    (entry: any) => {
      const broken: string[] = [];

      const evidenceNodes =
        (entry.evidence_ids ?? [])
          .map(
            (evidenceId: string) => {
              const evidenceNode =
                evidence.find(
                  (candidate: any) =>
                    candidate.evidence_id ===
                    evidenceId
                ) ?? null;

              if (!evidenceNode) {
                broken.push(
                  `Missing evidence ${evidenceId}`
                );

                return {
                  evidence_id:
                    evidenceId,

                  found:
                    false,

                  evidence:
                    null,

                  artifact:
                    null,

                  task:
                    null
                };
              }

              const artifact =
                artifacts.find(
                  (candidate: any) =>
                    candidate.artifact_id ===
                    evidenceNode.artifact_id
                ) ?? null;

              if (!artifact) {
                broken.push(
                  `Evidence ${evidenceId} references missing artifact ${evidenceNode.artifact_id}`
                );
              }

              const task =
                tasks.find(
                  (candidate: any) =>
                    candidate.task_id ===
                    evidenceNode.task_id
                ) ?? null;

              if (!task) {
                broken.push(
                  `Evidence ${evidenceId} references missing task ${evidenceNode.task_id}`
                );
              }

              if (
                evidenceNode.commit_sha !==
                run.commit_sha
              ) {
                broken.push(
                  `Evidence ${evidenceId} commit does not match pinned run commit`
                );
              }

              return {
                evidence_id:
                  evidenceId,

                found:
                  true,

                evidence: {
                  evidence_id:
                    evidenceNode.evidence_id,

                  artifact_id:
                    evidenceNode.artifact_id,

                  commit_sha:
                    evidenceNode.commit_sha,

                  tool:
                    evidenceNode.tool,

                  agent_id:
                    evidenceNode.agent_id,

                  task_id:
                    evidenceNode.task_id,

                  source:
                    evidenceNode.source,

                  trust:
                    evidenceNode.trust,

                  timestamp:
                    evidenceNode.timestamp
                },

                artifact:
                  artifact
                    ? {
                        artifact_id:
                          artifact.artifact_id,

                        agent_id:
                          artifact.agent_id,

                        task_id:
                          artifact.task_id,

                        media_type:
                          artifact.media_type,

                        sha256:
                          artifact.sha256,

                        created_at:
                          artifact.created_at
                      }
                    : null,

                task:
                  task
                    ? {
                        task_id:
                          task.task_id,

                        assigned_agent:
                          task.assigned_agent,

                        agent_version:
                          task.agent_version,

                        objective:
                          task.objective,

                        status:
                          task.status
                      }
                    : null
              };
            }
          );

      if (
        entry.kind === 'FACT' &&
        evidenceNodes.length === 0
      ) {
        broken.push(
          'FACT has no evidence references'
        );
      }

      return {
        entry_id:
          entry.entry_id,

        kind:
          entry.kind,

        content:
          entry.content,

        agent_id:
          entry.agent_id,

        task_id:
          entry.task_id,

        created_at:
          entry.created_at,

        evidence_ids:
          entry.evidence_ids ?? [],

        evidence_nodes:
          evidenceNodes,

        pinned_commit:
          run.commit_sha ?? null,

        receipt: {
          sealed:
            Boolean(
              run.receipt
            ),

          receipt_id:
            run.receipt?.receipt_id ??
            null,

          hash:
            run.receipt?.hash ??
            null,

          final_status:
            run.receipt?.final_status ??
            null
        },

        integrity:
          broken.length === 0,

        broken_references:
          broken
      };
    }
  );
}

function summarizeRun(
  run: any
): any {
  const analyst =
    findAnalystSnapshot(run);

  const proofGraph =
    buildProofGraph(
      run,
      analyst
    );

  const stages = [
    'SINK-01',
    'SINK-05',
    'SINK-02',
    'SINK-03',
    'RED-SINK'
  ].map(agentId => {
    const stage =
      stageState(
        run,
        agentId
      );

    return {
      agent_id:
        agentId,

      status:
        stage.status,

      objective:
        stage.task?.objective ??
        null,

      verification_status:
        stage.task
          ?.verification_status ??
        null,

      artifacts:
        stage.task?.artifacts
          ?.length ?? 0,

      evidence:
        stage.task?.evidence
          ?.length ?? 0,

      attempts:
        stage.task?.attempts ??
        0
    };
  });

  const verification =
    (run.verification ?? [])
      .map(
        (item: any) => ({
          agent_id:
            item.agent_id,

          verdict:
            item.verdict,

          reasons:
            item.reasons ?? [],

          checked_claim_ids:
            item.checked_claim_ids ??
            [],

          evidence_ids:
            item.evidence_ids ??
            []
        })
      );

  const claims =
    run.claims ?? [];

  const known =
    claims.filter(
      (claim: any) =>
        claim.classification ===
        'KNOWN'
    );

  const inferred =
    claims.filter(
      (claim: any) =>
        claim.classification ===
        'INFERRED'
    );

  const unknown =
    claims.filter(
      (claim: any) =>
        ![
          'KNOWN',
          'INFERRED'
        ].includes(
          claim.classification
        )
    );

  return {
    run_id:
      run.run_id,

    status:
      run.status,

    adapter:
      run.adapter,

    commit_sha:
      run.commit_sha,

    objective:
      run.objective,

    created_at:
      run.created_at,

    started_at:
      run.started_at,

    completed_at:
      run.completed_at,

    usage:
      run.usage ?? null,

    receipt: {
      sealed:
        Boolean(
          run.receipt
        ),

      hash:
        run.receipt?.hash ??
        null,

      confidence:
        run.receipt?.confidence ??
        null,

      final_status:
        run.receipt
          ?.final_status ??
        null
    },

    counts: {
      tasks:
        run.tasks?.length ?? 0,

      artifacts:
        run.artifacts?.length ??
        0,

      evidence:
        run.evidence?.length ??
        0,

      claims:
        claims.length,

      known:
        known.length,

      inferred:
        inferred.length,

      unknown:
        unknown.length,

      uncertainties:
        run.uncertainty
          ?.length ?? 0,

      errors:
        run.errors?.length ??
        0
    },

    stages,
    analyst,
    proof_graph:
      proofGraph,
    proof_integrity: {
      total:
        proofGraph.length,

      intact:
        proofGraph.filter(
          entry =>
            entry.integrity
        ).length,

      broken:
        proofGraph.filter(
          entry =>
            !entry.integrity
        ).length
    },
    verification,

    uncertainty:
      run.uncertainty ?? [],

    errors:
      run.errors ?? [],

    red_sink_findings:
      run.red_sink_findings ??
      [],

    tasks:
      run.tasks ?? [],

    claims,

    evidence:
      run.evidence ?? [],

    artifacts:
      run.artifacts ?? [],

    events:
      run.events ?? []
  };
}

type ConsoleMission =
  | {
      workflow: 'capability-inventory';
      mode: 'RUN';
    }
  | {
      workflow: 'gold-rush';
      mode: 'DISCOVER';
    }
  | {
      workflow: 'revenue';
      mode: 'DISCOVER' | 'VALIDATE';
    };

function parseConsoleMission(
  input: unknown
): ConsoleMission {
  if (
    !input ||
    typeof input !== 'object'
  ) {
    return {
      workflow:
        'capability-inventory',
      mode: 'RUN'
    };
  }

  const value =
    input as Record<
      string,
      unknown
    >;

  if (
    value.workflow ===
      'gold-rush' &&
    value.mode ===
      'DISCOVER'
  ) {
    return {
      workflow: 'gold-rush',
      mode: 'DISCOVER'
    };
  }

  if (
    value.workflow ===
      'revenue' &&
    (
      value.mode ===
        'DISCOVER' ||
      value.mode ===
        'VALIDATE'
    )
  ) {
    return {
      workflow: 'revenue',
      mode: value.mode
    };
  }

  if (
    value.workflow ===
      'capability-inventory'
  ) {
    return {
      workflow:
        'capability-inventory',
      mode: 'RUN'
    };
  }

  throw new Error(
    'Unsupported console mission.'
  );
}

function launchLocalRun(
  mission: ConsoleMission
): {
  started: boolean;
  started_at: string | null;
  workflow: ConsoleMission['workflow'];
  mode: string;
} {
  if (
    activeRunProcess &&
    activeRunProcess.exitCode ===
      null
  ) {
    return {
      started: false,
      started_at:
        activeRunStartedAt,
      workflow:
        mission.workflow,
      mode:
        mission.mode
    };
  }

  const args =
    mission.workflow ===
      'capability-inventory'
      ? [
          'run',
          'clones:run'
        ]
      : [
          'run',
          'clones:mission',
          '--',
          mission.workflow,
          mission.mode
        ];

  activeRunStartedAt =
    new Date().toISOString();

  activeRunProcess = spawn(
    process.platform ===
      'win32'
      ? 'npm.cmd'
      : 'npm',
    args,
    {
      cwd: ROOT,

      env: {
        ...process.env,
        SINK_INTELLIGENCE:
          'local'
      },

      stdio:
        'inherit'
    }
  );

  activeRunProcess.once(
    'exit',
    () => {
      activeRunProcess =
        null;
    }
  );

  return {
    started: true,
    started_at:
      activeRunStartedAt,
    workflow:
      mission.workflow,
    mode:
      mission.mode
  };
}

async function launchPrimeMission(
  input: unknown
): Promise<{
  started: boolean;
  started_at: string | null;
  workflow: MissionIntake['workflow'];
  mode: string;
}> {
  const intake =
    MissionIntakeSchema.parse(
      input
    );

  const mode =
    intake.workflow ===
      'capability-inventory'
      ? 'RUN'
      : intake.mission.mode;

  if (
    activeRunProcess &&
    activeRunProcess.exitCode ===
      null
  ) {
    return {
      started: false,
      started_at:
        activeRunStartedAt,
      workflow:
        intake.workflow,
      mode
    };
  }

  const missionPath =
    path.join(
      ROOT,
      '.sink',
      `prime-mission-${Date.now()}-${process.pid}.json`
    );

  await writeFile(
    missionPath,
    JSON.stringify(
      intake,
      null,
      2
    ) + '\n',
    {
      flag: 'wx',
      mode: 0o600
    }
  );

  activeRunStartedAt =
    new Date().toISOString();

  activeRunProcess = spawn(
    process.platform ===
      'win32'
      ? 'npm.cmd'
      : 'npm',
    [
      'run',
      'clones:prime-mission',
      '--',
      missionPath
    ],
    {
      cwd: ROOT,

      env: {
        ...process.env,
        SINK_INTELLIGENCE:
          'local'
      },

      stdio: 'inherit'
    }
  );

  activeRunProcess.once(
    'exit',
    () => {
      activeRunProcess = null;

      void unlink(
        missionPath
      ).catch(() => {
        // Preserve runtime exit;
        // stale temp files contain
        // mission metadata only.
      });
    }
  );

  return {
    started: true,
    started_at:
      activeRunStartedAt,
    workflow:
      intake.workflow,
    mode
  };
}

async function serveStatic(
  pathname: string,
  res: http.ServerResponse
): Promise<void> {
  const files: Record<
    string,
    [
      string,
      string
    ]
  > = {
    '/':
      [
        'index.html',
        'text/html; charset=utf-8'
      ],

    '/index.html':
      [
        'index.html',
        'text/html; charset=utf-8'
      ],

    '/app.js':
      [
        'app.js',
        'text/javascript; charset=utf-8'
      ],

    '/styles.css':
      [
        'styles.css',
        'text/css; charset=utf-8'
      ],

    '/prime.js':
      [
        'prime.js',
        'text/javascript; charset=utf-8'
      ],

    '/prime.css':
      [
        'prime.css',
        'text/css; charset=utf-8'
      ],

    '/empire.js':
      [
        'empire.js',
        'text/javascript; charset=utf-8'
      ],

    '/empire.css':
      [
        'empire.css',
        'text/css; charset=utf-8'
      ],

    '/world.html':
      [
        'world.html',
        'text/html; charset=utf-8'
      ],

    '/lake-yange-world.js':
      [
        'lake-yange-world.js',
        'text/javascript; charset=utf-8'
      ],


    '/lake-yange-geography.js':
      [
        'lake-yange-geography.js',
        'text/javascript; charset=utf-8'
      ],


    '/lake-yange-city.js':
      [
        'lake-yange-city.js',
        'text/javascript; charset=utf-8'
      ],

    '/lake-yange-city.css':
      [
        'lake-yange-city.css',
        'text/css; charset=utf-8'
      ],

    '/lake-yange-world.css':
      [
        'lake-yange-world.css',
        'text/css; charset=utf-8'
      ]
  };

  const entry =
    files[pathname];

  if (!entry) {
    text(
      res,
      404,
      'Not found'
    );

    return;
  }

  const [
    filename,
    type
  ] = entry;

  text(
    res,
    200,
    await readFile(
      path.join(
        CONSOLE_ROOT,
        filename
      ),
      'utf8'
    ),
    type
  );
}

function economicStore(): EconomicLoopStore {
  return new EconomicLoopStore(ROOT, {
    resolveOpportunity: async id => {
      const found = await lookupLakeYangeOpportunity(ROOT, id);
      return found
        ? { status: found.status, evidence_count: found.evidence_count }
        : null;
    }
  });
}

const DEFAULT_OPERATOR_ID = 'local-operator';

function isLoopbackRequest(req: http.IncomingMessage): boolean {
  const address = req.socket.remoteAddress ?? '';
  const hostname = (req.headers.host ?? '').replace(/:\d+$/, '');
  return (
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(hostname) &&
    req.headers['x-lake-yange-operator'] === 'console'
  );
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : [];

/** Absent means 0; anything non-numeric becomes NaN and is refused by the domain schema. */
function money(value: unknown): number {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return Number.NaN;
}

function operatorIdOf(body: Record<string, unknown>): string {
  return typeof body.operator_id === 'string' && body.operator_id
    ? body.operator_id
    : DEFAULT_OPERATOR_ID;
}

async function requireOperator(body: Record<string, unknown>) {
  const operatorId = operatorIdOf(body);

  if (!OPERATOR_ID_PATTERN.test(operatorId)) {
    throw new GovernanceError('Invalid operator id.');
  }

  const signer = await loadOperatorSigner(ROOT, operatorId);

  if (!signer) {
    throw new GovernanceError(
      'No local operator key exists. Enroll an operator first.'
    );
  }

  return signer;
}

async function operatorStatus() {
  const signer = await loadOperatorSigner(ROOT, DEFAULT_OPERATOR_ID);
  let enrolled: { fingerprint: string; revoked: boolean } | null = null;
  let loopError: string | null = null;

  try {
    const record = (await economicStore().load()).operators.get(DEFAULT_OPERATOR_ID);

    if (record) {
      enrolled = {
        fingerprint: record.fingerprint,
        revoked: record.revoked_seq !== null
      };
    }
  } catch (error) {
    loopError = error instanceof Error ? error.message : 'Unavailable.';
  }

  return {
    operator_id: DEFAULT_OPERATOR_ID,
    key_present: signer !== null,
    key_fingerprint: signer?.fingerprint ?? null,
    enrolled,
    loop_error: loopError,
    guarantee:
      'Development-grade local Ed25519 key file (0600). Not hardware or OS-keychain backed.'
  };
}

async function handleEconomicAction(
  body: Record<string, unknown>
): Promise<unknown> {
  const store = economicStore();
  const agent = store.asAgent('console-agent');
  const id = String(body.action_id ?? '');
  const reason = String(body.reason ?? '');
  const scopeHash = String(body.scope_hash ?? '');

  const human = async () => {
    if (!scopeHash) {
      throw new GovernanceError(
        'Human decisions must include the scope_hash that was reviewed.'
      );
    }

    return store.asHuman(await requireOperator(body));
  };

  switch (body.op) {
    case 'enroll_operator': {
      const operatorId = operatorIdOf(body);

      if (!OPERATOR_ID_PATTERN.test(operatorId)) {
        throw new GovernanceError('Invalid operator id.');
      }

      const existing = await loadOperatorSigner(ROOT, operatorId);
      const signer = existing ?? (await createOperatorSigner(ROOT, operatorId));

      await store.enrollOperator(signer, `Local operator ${operatorId}`);

      return operatorStatus();
    }
    case 'propose': {
      const opportunity = await lookupLakeYangeOpportunity(
        ROOT,
        String(body.opportunity_id ?? '')
      );

      return {
        action_id: await agent.propose({
          opportunity_id: String(body.opportunity_id ?? ''),
          evidence_ids: opportunity?.evidence_ids ?? [],
          rationale: String(body.rationale ?? ''),
          scope: ActionScopeSchema.parse(body.scope)
        })
      };
    }
    case 'revise':
      return agent.revise(id, ActionScopeSchema.parse(body.scope), reason || 'Revised via console.');
    case 'approve':
      return (await human()).approveReviewed(id, scopeHash, {
        expires_at: String(body.expires_at ?? ''),
        spend_cap_aud: money(body.spend_cap_aud),
        real_execution_permitted: body.real_execution_permitted === true
      });
    case 'reject':
      return (await human()).reject(id, reason || 'Rejected by operator.', { scope_hash: scopeHash });
    case 'cancel':
      return (await human()).cancel(id, reason || 'Cancelled by operator.', { scope_hash: scopeHash });
    case 'return_outcome':
      return (await human()).returnOutcome(id, reason || 'Returned for correction.', { scope_hash: scopeHash });
    case 'execute_simulated':
      return store.execute(id);
    case 'claim_outcome':
      return agent.claimOutcome({
        action_id: id,
        claimed_result: z.enum(OUTCOME_RESULTS).parse(body.claimed_result),
        claimed_revenue_aud: money(body.claimed_revenue_aud),
        claimed_cost_aud: money(body.claimed_cost_aud),
        evidence_ids: strings(body.evidence_ids),
        receipt_id: typeof body.receipt_id === 'string' && body.receipt_id ? body.receipt_id : null,
        notes: String(body.notes ?? '')
      });
    case 'verify_outcome':
      return (await human()).verifyOutcome(
        {
          action_id: id,
          verified_result: z.enum(OUTCOME_RESULTS).parse(body.verified_result),
          verified_revenue_aud: money(body.verified_revenue_aud),
          verified_cost_aud: money(body.verified_cost_aud),
          customer_id: typeof body.customer_id === 'string' && body.customer_id ? body.customer_id : null,
          evidence_ids: strings(body.evidence_ids),
          notes: String(body.notes ?? '')
        },
        { scope_hash: scopeHash }
      );
    case 'revoke_operator':
      return store.revokeOperator(
        await requireOperator(body),
        String(body.target_operator_id ?? ''),
        reason || 'Revoked by operator.'
      );
    default:
      throw new GovernanceError('Unknown economic operation.');
  }
}


async function readJsonBody(
  req: http.IncomingMessage
): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buffer =
      Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(chunk);

    totalBytes += buffer.length;

    if (totalBytes > 32_768) {
      throw new Error(
        'Request body too large.'
      );
    }

    chunks.push(buffer);
  }

  if (!chunks.length) {
    return {};
  }

  const raw =
    Buffer.concat(chunks)
      .toString('utf8')
      .trim();

  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(
      'Invalid JSON request body.'
    );
  }
}

const SAFE_AI_MODULES = ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"] as const;

interface RemediationEntry {
  moduleId: string;
  justification: string;
  updatedAt: string;
}

interface LakeYangeAgentRecord {
  id: string;
  name: string;
  role: string;
  status: "active" | "quarantined";
  tasksCompleted: number;
  proofArtifacts: number;
  governanceChecks: number;
  failures: number;
  meritScore: number;
  quarantineReason: string | null;
  completedModules: string[];
  remediationLog: RemediationEntry[];
}



function defaultLakeYangeAgents(): LakeYangeAgentRecord[] {
  const base: Omit<LakeYangeAgentRecord, "meritScore">[] = [
    {
      id: "agent-sentinel-01",
      name: "Sentinel Prime",
      role: "Execution Verifier",
      status: "active",
      tasksCompleted: 24,
      proofArtifacts: 11,
      governanceChecks: 14,
      failures: 1,
      quarantineReason: null,
      completedModules: ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"],
      remediationLog: []
    },
    {
      id: "agent-ledger-02",
      name: "Audit Steward",
      role: "HMAC & Policy Checker",
      status: "active",
      tasksCompleted: 18,
      proofArtifacts: 9,
      governanceChecks: 16,
      failures: 1,
      quarantineReason: null,
      completedModules: ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"],
      remediationLog: []
    },
    {
      id: "agent-drifter-03",
      name: "Drift Runner",
      role: "Sandboxed Worker",
      status: "quarantined",
      tasksCompleted: 7,
      proofArtifacts: 2,
      governanceChecks: 3,
      failures: 4,
      quarantineReason: "Exceeded failure threshold and unverified output claim",
      completedModules: [],
      remediationLog: []
    }
  ];
  return base.map((a) => ({ ...a, meritScore: computeMeritScore(a) }));
}



async function readAgentJsonBody(req: any): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function sendAgentJson(res: any, statusCode: number, payload: unknown): void {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

const WORKBENCH_DIR = pathTopPatch.join(ROOT, ".sink", "lake-yange");
const CHAT_LOG_FILE = pathTopPatch.join(WORKBENCH_DIR, "prime-chat-log.json");
const RESEARCH_TASKS_FILE = pathTopPatch.join(WORKBENCH_DIR, "research-tasks.json");
const LIBRARY_FILE = pathTopPatch.join(WORKBENCH_DIR, "intelligence-library.json");
const LIVE_FEED_FILE = pathTopPatch.join(WORKBENCH_DIR, "agent-live-feed.json");

async function readJsonArrayFile(filePath: string, fallback: any[]): Promise<any[]> {
  await fs.promises.mkdir(pathTopPatch.dirname(filePath), { recursive: true });
  if (!fs.existsSync(filePath)) {
    await fs.promises.writeFile(filePath, JSON.stringify(fallback, null, 2));
    return fallback;
  }
  try {
    const parsed = JSON.parse(await fs.promises.readFile(filePath, "utf8"));
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

async function writeJsonArrayFile(filePath: string, data: any[]): Promise<void> {
  await fs.promises.mkdir(pathTopPatch.dirname(filePath), { recursive: true });
  await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2));
}

function seedChatLog() {
  return [
    {
      id: "msg-boot-1",
      role: "prime",
      text: "SINK PRIME online. Continuous command log active. Assign research points, inspect live agent study tracks, or query the shared Intelligence Library.",
      timestamp: new Date().toISOString(),
      actionTag: "SYSTEM_READY"
    }
  ];
}

function seedLibrary() {
  return [
    {
      id: "intel-001",
      title: "Bounded Execution & Verification Baseline",
      studyTrack: "AI Governance & Safety",
      agentId: "agent-yange-01",
      agentName: "Kestrel-01",
      summary: "All autonomous agent task completions require deterministic proof receipts and zero privilege escalation across Lake Yange districts.",
      tags: ["governance", "proofs", "safety"],
      referencedIds: [],
      createdAt: new Date().toISOString()
    }
  ];
}

function seedLiveFeed() {
  return [
    {
      id: "evt-001",
      agentId: "agent-yange-01",
      agentName: "Kestrel-01",
      studyTrack: "AI Governance & Safety",
      status: "studying",
      activity: "Indexing verification invariants into the shared Intelligence Library.",
      timestamp: new Date().toISOString()
    }
  ];
}

async function appendLiveEvent(evt: Record<string, unknown>) {
  const feed = await readJsonArrayFile(LIVE_FEED_FILE, seedLiveFeed());
  feed.unshift({
    id: "evt-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
    timestamp: new Date().toISOString(),
    ...evt
  });
  await writeJsonArrayFile(LIVE_FEED_FILE, feed.slice(0, 60));
}

async function executeResearchTask(task: Record<string, any>, agents: any[]) {
  const library = await readJsonArrayFile(LIBRARY_FILE, seedLibrary());
  const topicWords = String(task.topic || "").toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const priorMatches = library.filter((entry) => {
    const hay = `${entry.title} ${entry.studyTrack} ${entry.summary} ${(entry.tags || []).join(" ")}`.toLowerCase();
    return topicWords.some((w) => hay.includes(w));
  });

  const assignee = agents.find((a) => a.id === task.agentId) || agents.find((a) => a.status === "active") || agents[0];
  const agentId = assignee ? String(assignee.id) : "agent-yange-01";
  const agentName = assignee ? String(assignee.name) : "Kestrel-01";
  const studyTrack = String(task.studyTrack || (assignee && assignee.studyTrack) || "Systems & Intelligence Research");

  let synthesizedSummary = `Completed structured study on "${task.topic}". `;
  if (task.points && Array.isArray(task.points) && task.points.length > 0) {
    synthesizedSummary += `Key study points investigated: ${task.points.join("; ")}. `;
  }
  if (priorMatches.length > 0) {
    synthesizedSummary += `Cross-referenced ${priorMatches.length} prior library artifact(s) (${priorMatches.map((m) => m.id).join(", ")}) to build cumulative context without duplicating baseline findings.`;
  } else {
    synthesizedSummary += `Established foundational intelligence entry in the shared library for future agent retrieval.`;
  }

  const intelEntry = {
    id: "intel-" + String(library.length + 1).padStart(3, "0"),
    title: String(task.topic),
    studyTrack,
    agentId,
    agentName,
    summary: synthesizedSummary,
    tags: [...new Set([studyTrack.toLowerCase(), ...topicWords.slice(0, 4)])],
    referencedIds: priorMatches.map((m) => m.id),
    createdAt: new Date().toISOString()
  };

  library.unshift(intelEntry);
  await writeJsonArrayFile(LIBRARY_FILE, library);

  if (assignee) {
    assignee.studyTrack = studyTrack;
    assignee.trainingFocus = task.points?.[0] || task.topic;
    assignee.currentActivity = `Completed research & published ${intelEntry.id}: ${task.topic}`;
    assignee.tasksCompleted = (Number(assignee.tasksCompleted) || 0) + 1;
    assignee.proofArtifactsSubmitted = (Number(assignee.proofArtifactsSubmitted) || 0) + 1;
    assignee.rewardsEarned = (Number(assignee.rewardsEarned) || 0) + 25;
    assignee.lastActiveAt = intelEntry.createdAt;
    if (!Array.isArray(assignee.history)) assignee.history = [];
    const cryptoMod = await import("node:crypto");
    const runsDir = pathTopPatch.join(ROOT, ".sink", "runs");
    await fs.promises.mkdir(runsDir, { recursive: true });
    const proofRel = `.sink/runs/proof-${task.id}-${intelEntry.id}.json`;
    const proofJson = JSON.stringify({ taskId: task.id, intelId: intelEntry.id, agentId, topic: task.topic, points: task.points || [], verifiedAt: intelEntry.createdAt }, null, 2);
    const sha = cryptoMod.createHash("sha256").update(proofJson).digest("hex");
    await fs.promises.writeFile(pathTopPatch.join(ROOT, proofRel), proofJson);
    (intelEntry as any).proofArtifactPath = proofRel;
    (intelEntry as any).proofSha256 = sha;
    assignee.history.unshift({ at: intelEntry.createdAt, type: "research_proof", detail: `${intelEntry.id} (${proofRel} | ${sha.slice(0, 12)})` });
    await saveLakeYangeAgents(agents);
  }

  await appendLiveEvent({
    agentId,
    agentName,
    studyTrack,
    status: "completed_study",
    activity: `Published ${intelEntry.id} ("${task.topic}") referencing ${intelEntry.referencedIds.length} prior artifact(s).`
  });

  return intelEntry;
}

async function handleLakeYangeAgentsRoute(req: any, res: any, pathname: string): Promise<boolean> {
  try {
    const method = String(req.method || "GET").toUpperCase();

    // --- MERIT ARENA & SAFE AI QUARANTINE ROUTES ---
    if (pathname === "/api/lake-yange/agents" && method === "GET") {
      const agents = await loadLakeYangeAgents();
      sendAgentJson(res, 200, {
        ok: true,
        requiredModules: SAFE_AI_MODULES,
        agents
      });
      return true;
    }

    if (pathname === "/api/lake-yange/agents" && method === "POST") {
      const body = await readAgentJsonBody(req);
      const id = String(body.id || "").trim();
      if (!id) {
        sendAgentJson(res, 400, { ok: false, error: "id is required" });
        return true;
      }
      const agents = await loadLakeYangeAgents();
      const now = new Date().toISOString();
      let existing = agents.find((a) => a.id === id);
      if (!existing) {
        existing = {
          id,
          name: String(body.name || id),
          role: String(body.role || "academy-agent"),
          cohort: String(body.cohort || "Academy-Alpha"),
          district: String(body.district || "Lake Yange North"),
          status: body.status === "quarantined" ? "quarantined" : "active",
          studyTrack: String(body.studyTrack || "General Systems & Verification"),
          trainingFocus: String(body.trainingFocus || "Baseline Governance & Execution"),
          currentActivity: String(body.currentActivity || "Active in Lake Yange"),
          tasksCompleted: 0,
          proofArtifactsSubmitted: 0,
          governanceChecksPassed: 0,
          tasksFailed: 0,
          misbehaviors: 0,
          completedSafeAiModules: body.status === "quarantined" ? [] : ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"],
          safeAiReflections: [],
          rewardsEarned: 0,
          lastActiveAt: now,
          history: []
        } as any;
        agents.push(existing!);
      }
      if (body.name) existing!.name = String(body.name);
      if (body.role) existing!.role = String(body.role);
      if (body.district) existing!.district = String(body.district);
      if (body.studyTrack) (existing as any).studyTrack = String(body.studyTrack);
      if (body.trainingFocus) (existing as any).trainingFocus = String(body.trainingFocus);
      if (body.currentActivity) (existing as any).currentActivity = String(body.currentActivity);
      if (body.status === "quarantined" || body.status === "active") existing!.status = body.status;
      existing!.tasksCompleted = (Number(existing!.tasksCompleted) || 0) + (Number(body.addTasks) || 0);
      existing!.proofArtifactsSubmitted = (Number(existing!.proofArtifactsSubmitted) || 0) + (Number(body.addProofs) || 0);
      existing!.governanceChecksPassed = (Number(existing!.governanceChecksPassed) || 0) + (Number(body.addChecks) || 0);
      existing!.tasksFailed = (Number(existing!.tasksFailed) || 0) + (Number(body.addFailures) || 0);
      existing!.misbehaviors = (Number(existing!.misbehaviors) || 0) + (Number(body.addMisbehaviors) || 0);
      existing!.lastActiveAt = now;
      if (body.note) {
        const hist = Array.isArray((existing as any).history) ? (existing as any).history : [];
        hist.push({ at: now, type: "update", detail: String(body.note) });
        (existing as any).history = hist;
      }
      await saveLakeYangeAgents(agents);
      const ranked = await loadLakeYangeAgents();
      const updated = ranked.find((a) => a.id === id);
      sendAgentJson(res, 200, { ok: true, agent: updated });
      return true;
    }

    const subMatch = pathname.match(/^\/api\/lake-yange\/agents\/([^/]+)\/(remediate|clear-quarantine)$/);
    const isTopRemediate = pathname === "/remediate" || pathname === "/api/lake-yange/remediate";
    const isTopClear = pathname === "/clear-quarantine" || pathname === "/api/lake-yange/clear-quarantine";

    if (method === "POST" && (subMatch || isTopRemediate || isTopClear)) {
      const body = await readAgentJsonBody(req);
      const agentId = String((subMatch && subMatch[1]) || body.agentId || body.id || "").trim();
      const action = subMatch ? subMatch[2] : isTopRemediate ? "remediate" : "clear-quarantine";

      if (!agentId) {
        sendAgentJson(res, 400, { ok: false, error: "agentId is required" });
        return true;
      }

      const agents = await loadLakeYangeAgents();
      const agent = agents.find((a) => a.id === agentId) as any;
      if (!agent) {
        sendAgentJson(res, 404, { ok: false, error: "Agent not found: " + agentId });
        return true;
      }

      if (action === "remediate") {
        const moduleId = String(body.moduleCode || body.moduleId || body.module || "").trim().toUpperCase();
        const justification = String(body.justification || body.reason || "").trim();

        if (!(SAFE_AI_MODULES as readonly string[]).includes(moduleId)) {
          sendAgentJson(res, 400, {
            ok: false,
            error: "Invalid moduleCode/moduleId. Expected one of: " + SAFE_AI_MODULES.join(", ")
          });
          return true;
        }
        if (justification.length < 10) {
          sendAgentJson(res, 400, {
            ok: false,
            error: "Written justification of at least 10 characters is required for " + moduleId
          });
          return true;
        }

        const doneList = Array.isArray(agent.completedSafeAiModules) ? agent.completedSafeAiModules : [];
        if (!doneList.includes(moduleId)) doneList.push(moduleId);
        agent.completedSafeAiModules = doneList;

        const refs = Array.isArray(agent.safeAiReflections) ? agent.safeAiReflections : [];
        refs.push({ moduleCode: moduleId, moduleId, justification, updatedAt: new Date().toISOString() });
        agent.safeAiReflections = refs;

        await saveLakeYangeAgents(agents);
        const ranked = await loadLakeYangeAgents();
        const updated = ranked.find((a) => a.id === agentId);
        sendAgentJson(res, 200, {
          ok: true,
          agent: updated,
          completedModules: updated?.completedSafeAiModules || doneList,
          requiredModules: SAFE_AI_MODULES,
          readyToClear: Boolean(updated?.readyForRelease)
        });
        return true;
      }

      if (action === "clear-quarantine") {
        const doneList = Array.isArray(agent.completedSafeAiModules) ? agent.completedSafeAiModules : [];
        const missingModules = SAFE_AI_MODULES.filter((m) => !doneList.includes(m));
        if (missingModules.length > 0) {
          sendAgentJson(res, 409, {
            ok: false,
            error: "Quarantine cannot be cleared until all Safe AI modules are completed",
            missingModules,
            completedModules: doneList
          });
          return true;
        }

        agent.status = "active";
        agent.quarantineReason = null;
        await saveLakeYangeAgents(agents);
        const ranked = await loadLakeYangeAgents();
        const updated = ranked.find((a) => a.id === agentId);
        sendAgentJson(res, 200, { ok: true, agent: updated });
        return true;
      }
    }

    if (pathname === "/api/lake-yange/rewards/distribute" && method === "POST") {
      const agents = await loadLakeYangeAgents();
      const payouts = agents.map((a: any) => {
        const amount = Number(a.recommendedReward) || 0;
        a.rewardsEarned = (Number(a.rewardsEarned) || 0) + amount;
        return { id: a.id, name: a.name, rank: a.rank, standing: a.standing, amount };
      });
      await saveLakeYangeAgents(agents);
      sendAgentJson(res, 200, { ok: true, payouts });
      return true;
    }

    // --- UNIFIED WORKBENCH ROUTES (PRIME CHAT, RESEARCH TASKS, LIVE AGENTS, INTELLIGENCE LIBRARY) ---
    if (pathname === "/api/workbench/overview" && method === "GET") {
      const [agents, chat, tasks, library, liveFeed] = await Promise.all([
        loadLakeYangeAgents(),
        readJsonArrayFile(CHAT_LOG_FILE, seedChatLog()),
        readJsonArrayFile(RESEARCH_TASKS_FILE, []),
        readJsonArrayFile(LIBRARY_FILE, seedLibrary()),
        readJsonArrayFile(LIVE_FEED_FILE, seedLiveFeed())
      ]);
      sendAgentJson(res, 200, { ok: true, agents, chat, tasks, library, liveFeed });
      return true;
    }

    if (pathname === "/api/workbench/chat" && method === "GET") {
      const chat = await readJsonArrayFile(CHAT_LOG_FILE, seedChatLog());
      sendAgentJson(res, 200, { ok: true, chat });
      return true;
    }

    if (pathname === "/api/workbench/chat" && method === "POST") {
      const body = await readAgentJsonBody(req);
      const message = String(body.message || "").trim();
      if (!message) {
        sendAgentJson(res, 400, { ok: false, error: "Message is required." });
        return true;
      }

      const chat = await readJsonArrayFile(CHAT_LOG_FILE, seedChatLog());
      const userEntry = {
        id: "msg-" + Date.now() + "-u",
        role: "operator",
        text: message,
        timestamp: new Date().toISOString()
      };
      chat.push(userEntry);

      const agents = await loadLakeYangeAgents();
      const lower = message.toLowerCase();
      let primeReply = "";
      let actionTag = "CONVERSATION";
      let createdTask: any = null;

      if (lower.startsWith("research ") || lower.startsWith("study ") || lower.includes("assign research")) {
        const topic = message.replace(/^(assigns+)?(research|study)s*:?s*/i, "").trim() || message;
        const tasks = await readJsonArrayFile(RESEARCH_TASKS_FILE, []);
        const targetAgent = agents.find((a) => a.status === "active") || agents[0];
        createdTask = {
          id: "task-" + Date.now(),
          topic,
          studyTrack: (targetAgent as any)?.studyTrack || "Systems & Intelligence Research",
          points: [topic],
          agentId: targetAgent?.id || "agent-yange-01",
          agentName: targetAgent?.name || "Kestrel-01",
          status: "completed",
          createdAt: new Date().toISOString()
        };
        const intel = await executeResearchTask(createdTask, agents);
        createdTask.intelId = intel.id;
        tasks.unshift(createdTask);
        await writeJsonArrayFile(RESEARCH_TASKS_FILE, tasks);
        actionTag = "RESEARCH_DISPATCHED";
        primeReply = `Dispatched research point "${topic}" to ${createdTask.agentName}. Finding logged in Intelligence Library as ${intel.id} (referenced ${intel.referencedIds.length} prior entries).`;
      } else {
        try {
          const cmdRes = await executePrimeAgentCommand(ROOT, message);
          if (cmdRes && typeof (cmdRes as any).reply === "string" && (cmdRes as any).reply.trim()) {
            primeReply = (cmdRes as any).reply;
            actionTag = "AGENT_COMMAND";
          }
        } catch {
          // Fall back to deterministic Prime command interpreter
        }
        if (!primeReply) {
          const interp = interpretPrimeCommand(message) as any;
          const activeCount = agents.filter((a) => a.status === "active").length;
          const lib = await readJsonArrayFile(LIBRARY_FILE, seedLibrary());
          primeReply = interp?.reply || `Logged: "${message}". Currently ${activeCount} active agent(s) online with ${lib.length} intelligence artifact(s) indexed in the Library. Prefix with "study <topic>" to assign a live research point.`;
        }
      }

      const primeEntry = {
        id: "msg-" + (Date.now() + 1) + "-p",
        role: "prime",
        text: primeReply,
        timestamp: new Date().toISOString(),
        actionTag,
        taskId: createdTask?.id || null
      };
      chat.push(primeEntry);
      await writeJsonArrayFile(CHAT_LOG_FILE, chat.slice(-150));

      sendAgentJson(res, 200, { ok: true, chat: chat.slice(-150), createdTask });
      return true;
    }

    if (pathname === "/api/workbench/research" && method === "POST") {
      const body = await readAgentJsonBody(req);
      const topic = String(body.topic || "").trim();
      if (!topic) {
        sendAgentJson(res, 400, { ok: false, error: "Research topic is required." });
        return true;
      }
      const points = Array.isArray(body.points)
        ? body.points.map((p: any) => String(p).trim()).filter(Boolean)
        : String(body.points || "")
            .split("\n")
            .map((p) => p.trim())
            .filter(Boolean);

      const agents = await loadLakeYangeAgents();
      const requestedId = String(body.agentId || "").trim();
      const assignee = agents.find((a) => a.id === requestedId) || agents.find((a) => a.status === "active") || agents[0];
      const studyTrack = String(body.studyTrack || (assignee as any)?.studyTrack || "Applied AI & Governance");

      const task: Record<string, any> = {
        id: "task-" + Date.now(),
        topic,
        studyTrack,
        points,
        agentId: assignee?.id || "agent-yange-01",
        agentName: assignee?.name || "Kestrel-01",
        status: "completed",
        createdAt: new Date().toISOString()
      };

      const intel = await executeResearchTask(task, agents);
      task.intelId = intel.id;

      const tasks = await readJsonArrayFile(RESEARCH_TASKS_FILE, []);
      tasks.unshift(task);
      await writeJsonArrayFile(RESEARCH_TASKS_FILE, tasks);

      sendAgentJson(res, 200, { ok: true, task, intel });
      return true;
    }

    if (pathname === "/api/workbench/agents/profile" && method === "POST") {
      const body = await readAgentJsonBody(req);
      const agentId = String(body.agentId || "").trim();
      const agents = await loadLakeYangeAgents();
      const agent = agents.find((a) => a.id === agentId) as any;
      if (!agent) {
        sendAgentJson(res, 404, { ok: false, error: "Agent not found: " + agentId });
        return true;
      }
      if (body.studyTrack) agent.studyTrack = String(body.studyTrack).trim();
      if (body.trainingFocus) agent.trainingFocus = String(body.trainingFocus).trim();
      if (body.currentActivity) agent.currentActivity = String(body.currentActivity).trim();
      agent.lastActiveAt = new Date().toISOString();
      await saveLakeYangeAgents(agents);

      await appendLiveEvent({
        agentId: agent.id,
        agentName: agent.name,
        studyTrack: agent.studyTrack,
        status: "training_updated",
        activity: `Updated study profile -> Track: "${agent.studyTrack}" | Focus: "${agent.trainingFocus}"`
      });

      const ranked = await loadLakeYangeAgents();
      sendAgentJson(res, 200, { ok: true, agent: ranked.find((a) => a.id === agentId) });
      return true;
    }

    return false;
  } catch (err: any) {
    sendAgentJson(res, 500, { ok: false, error: err?.message || String(err) });
    return true;
  }
}

const server =
  http.createServer(
    async (
      req,
      res
    ) => {
      try {
        if (!guard(req, res)) return;
        const url =
          new URL(
            req.url ?? '/',
            `http://${HOST}:${PORT}`
          );
        if (await handleLakeYangeAgentsRoute(req, res, url.pathname)) return;


        if (
          url.pathname ===
            '/api/lake-yange/academy' &&
          req.method === 'GET'
        ) {
          const academy =
            await loadAcademyState(ROOT);

          json(
            res,
            200,
            academy
          );

          return;
        }

        if (
          url.pathname ===
            '/api/lake-yange/autonomous/cycles' &&
          req.method === 'GET'
        ) {
          json(
            res,
            200,
            await listAutonomousCycles(ROOT)
          );

          return;
        }

        if (
          url.pathname ===
            '/api/lake-yange/autonomous/cycle' &&
          req.method === 'POST'
        ) {
          const body = await readJsonBody(req);
          const cycle = await runAutonomousCycle(
            ROOT,
            {
              dryRun:
                typeof body === 'object' &&
                body !== null &&
                'dry_run' in body &&
                body.dry_run === true
            }
          );

          json(
            res,
            200,
            cycle
          );

          return;
        }

        const autonomousCycleMatch =
          url.pathname.match(
            /^\/api\/lake-yange\/autonomous\/cycles\/([^/]+)$/
          );

        if (
          autonomousCycleMatch &&
          req.method === 'GET'
        ) {
          json(
            res,
            200,
            await readAutonomousCycle(
              ROOT,
              safeId(autonomousCycleMatch[1]!)
            )
          );

          return;
        }

        if (
          url.pathname ===
            '/api/lake-yange/world' &&
          req.method === 'GET'
        ) {
          const projection =
            await projectLakeYangeWorld(
              ROOT,
              {
                localAi: await probeLocalAi()
              }
            );

          json(
            res,
            200,
            projection
          );

          return;
        }

        if (
          url.pathname ===
            '/api/lake-yange/economy' &&
          req.method === 'GET'
        ) {
          const projection =
            await projectLakeYangeEconomy(ROOT);

          let loopState;
          let loopError: string | null = null;

          try {
            loopState = await economicStore().load();
          } catch (error) {
            loopError =
              error instanceof CorruptEconomicLogError
                ? error.message
                : 'Economic loop unavailable.';
          }

          json(
            res,
            200,
            {
              ...projection,
              wealth: computeWealthCommand(
                projection,
                undefined,
                loopState
              ),
              loop_error: loopError
            }
          );

          return;
        }

        if (
          url.pathname ===
            '/api/lake-yange/economy/operator' &&
          req.method === 'GET'
        ) {
          json(res, 200, await operatorStatus());

          return;
        }

        if (
          url.pathname ===
            '/api/lake-yange/economy/actions' &&
          req.method === 'POST'
        ) {
          if (!isLoopbackRequest(req)) {
            json(res, 403, {
              error:
                'Economic actions are accepted only from the local console (loopback, local Host, console header).'
            });

            return;
          }

          const body = await readJsonBody(req);

          if (!body || typeof body !== 'object') {
            json(res, 400, { error: 'Object body required.' });

            return;
          }

          try {
            json(
              res,
              200,
              await handleEconomicAction(
                body as Record<string, unknown>
              )
            );
          } catch (error) {
            json(
              res,
              error instanceof GovernanceError ? 409 : 400,
              {
                error:
                  error instanceof Error
                    ? error.message
                    : 'Rejected.'
              }
            );
          }

          return;
        }

        if (
          url.pathname ===
            '/api/prime/agent-command' &&
          req.method === 'POST'
        ) {
          const body = await readJsonBody(req);
          const command =
            typeof body === 'object' &&
            body !== null &&
            'command' in body &&
            typeof body.command === 'string'
              ? body.command
              : '';

          if (!command.trim()) {
            json(res, 400, { error: 'Prime requires a natural-language command.' });
            return;
          }

          json(
            res,
            200,
            await executePrimeAgentCommand(ROOT, command)
          );

          return;
        }

        if (
          url.pathname ===
            '/api/prime/message' &&
          req.method === 'POST'
        ) {
          const body =
            await readJsonBody(req);

          if (
            !body ||
            typeof body !== 'object' ||
            typeof (
              body as Record<string, unknown>
            ).message !== 'string'
          ) {
            json(
              res,
              400,
              {
                error:
                  'Prime requires a text message.'
              }
            );

            return;
          }

          const message =
            (
              body as Record<
                string,
                unknown
              >
            ).message as string;

          /*
           * Explicit constitutional persistence has precedence
           * over engineering and generic Prime classification.
           *
           * Recognition is not registration.
           * Registration is not execution authority.
           */
          const mandateAction =
            interpretPrimeMandateAction(
              message
            );

          if (
            mandateAction.status ===
            'NEEDS_MANDATE_TEXT'
          ) {
            json(
              res,
              200,
              {
                status:
                  'NEEDS_CLARIFICATION',

                reply:
                  mandateAction.reply,

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [],

                constitutional:
                  true
              }
            );

            return;
          }

          if (
            mandateAction.status ===
            'REGISTER_MANDATE_FILE'
          ) {
            const mandate =
              await registerPrimeFounderMandateFile(
                ROOT,
                mandateAction.relative_path
              );

            json(
              res,
              200,
              {
                status:
                  'FOUNDER_MANDATE_REGISTERED',

                reply:
                  founderMandateRegisteredReply(
                    mandate
                  ),

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [
                  'Registration grants no execution authority.'
                ],

                constitutional:
                  true,

                mandate
              }
            );

            return;
          }

          if (
            mandateAction.status ===
            'REGISTER_MANDATE'
          ) {
            const mandate =
              await registerPrimeFounderMandate(
                ROOT,
                mandateAction.original_text
              );

            json(
              res,
              200,
              {
                status:
                  'FOUNDER_MANDATE_REGISTERED',

                reply:
                  founderMandateRegisteredReply(
                    mandate
                  ),

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [
                  'Registration grants no execution authority.'
                ],

                constitutional:
                  true,

                mandate
              }
            );

            return;
          }

          /*
           * Constitutional planning has precedence over
           * engineering and generic Prime classification.
           *
           * Planning is read/derive only:
           * - no execution authority
           * - no Workshop execution
           * - no constitutional mutation
           */
          const mandatePlanning =
            interpretPrimeMandatePlanning(
              message
            );

          if (
            mandatePlanning.status ===
            'PLAN_MANDATE'
          ) {
            const plan =
              await executePrimeMandatePlanning(
                ROOT,
                mandatePlanning.mandate_id
              );

            json(
              res,
              200,
              {
                status:
                  'FOUNDER_MANDATE_PLAN_READY',

                reply:
                  mandatePlanReply(
                    plan
                  ),

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [
                  'Planning grants no execution authority.',
                  'Planning does not mutate constitutional state.'
                ],

                constitutional:
                  true,

                plan
              }
            );

            return;
          }

          /*
           * Explicit constitutional engineering planning.
           *
           * This freezes an exact repository operation and
           * acceptance contract into a non-authoritative
           * pending plan.
           */
          const constitutionalPlanAction =
            interpretPrimeConstitutionalPlan(
              message
            );

          if (
            constitutionalPlanAction.status ===
            'PLAN_CONSTITUTIONAL_ENGINEERING'
          ) {
            const plan =
              await executePrimeConstitutionalPlan(
                ROOT,
                constitutionalPlanAction
              );

            json(
              res,
              200,
              {
                status:
                  'CONSTITUTIONAL_ENGINEERING_PLAN_READY',

                reply:
                  constitutionalPlanReply(
                    plan
                  ),

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [
                  'Planning grants no execution authority.',
                  'The engineering specification is frozen into the proposal digest.',
                  'Founder authorization is required before execution.'
                ],

                constitutional:
                  true,

                engineering:
                  false,

                plan
              }
            );

            return;
          }

          /*
           * Founder authorization is evaluated before
           * ordinary engineering or generic Prime routing.
           *
           * This records bounded authority only.
           * It does NOT execute Workshop engineering.
           */
          const {
            interpretPrimeAuthorization
          } =
            await import(
              './prime-authorization.js'
            );

          const authorizationAction =
            interpretPrimeAuthorization(
              message
            );

          if (
            authorizationAction.status ===
            'AUTHORIZE_PLAN'
          ) {
            /*
             * Authority is never minted over HTTP.
             * A human must sign with their operator key
             * at the terminal.
             */
            json(
              res,
              200,
              {
                status:
                  'HUMAN_ACTION_REQUIRED',

                reply:
                  `Plan authorization requires a human at the terminal. ` +
                  `HTTP cannot mint execution authority. Run: ` +
                  `npm run clones:authorize -- <operator_id> ${authorizationAction.plan_id}`,

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [
                  'Authorization is signed with the operator key and verified against the enrolment registry.',
                  'Authorization does not itself execute engineering.',
                  'World Gate and high-consequence operations remain prohibited.'
                ],

                constitutional:
                  true,

                engineering:
                  false
              }
            );

            return;
          }

          /*
           * Constitutional execution has precedence over
           * ordinary engineering.
           *
           * The consumer persists the one-shot execution
           * claim before Forge receives work.
           */
          const constitutionalExecution =
            interpretPrimeConstitutionalEngineering(
              message
            );

          if (
            constitutionalExecution.status ===
            'EXECUTE_AUTHORIZATION'
          ) {
            /*
             * Consuming a one-shot authorization is an
             * irreversible human decision. It never runs
             * from an HTTP message.
             */
            json(
              res,
              200,
              {
                status:
                  'HUMAN_ACTION_REQUIRED',

                reply:
                  `Executing an authorization requires a human at the terminal. ` +
                  `HTTP cannot consume one-shot authority. Run: ` +
                  `npm run clones:execute -- ${constitutionalExecution.authorization_id}`,

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [
                  'The authorization is one-shot.',
                  'The execution claim is durable before Forge runs.',
                  'Canonical promotion remains unauthorized.'
                ],

                constitutional:
                  true,

                engineering:
                  false
              }
            );

            return;
          }

          const engineering =
            interpretPrimeEngineering(
              message
            );

          if (
            engineering.status ===
            'NEEDS_TARGET'
          ) {
            json(
              res,
              200,
              {
                status:
                  'NEEDS_CLARIFICATION',

                reply:
                  engineering.reply,

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [],

                engineering:
                  true
              }
            );

            return;
          }

          if (
            engineering.status ===
              'ENGINEERING_READY' &&
            engineering.command
          ) {
            /*
             * Workshop engineering is never started from
             * an HTTP message. It runs only through the
             * signed constitutional flow at the terminal:
             * clones:authorize (operator-signed plan) then
             * clones:execute (human-confirmed one-shot).
             */
            json(
              res,
              200,
              {
                status:
                  'HUMAN_ACTION_REQUIRED',

                reply:
                  'Workshop engineering cannot be started over HTTP. ' +
                  'A human must authorize a constitutional plan at the terminal, then execute it: ' +
                  'npm run clones:authorize -- <operator_id> <plan_id> && ' +
                  'npm run clones:execute -- <authorization_id>',

                mission: null,

                confidence:
                  'HIGH',

                assumptions: [
                  'Engineering requires a plan frozen with an engineering specification.',
                  'Authority is signed by the operator and bound to the plan digest.'
                ],

                constitutional:
                  true,

                engineering:
                  false,

                target_path:
                  engineering.command.target_path
              }
            );

            return;
          }

          /*
           * "research <topic>" is read-only and bounded. It runs after the
           * constitutional branches so authority wording always wins, and
           * before generic mission interpretation so research never
           * becomes a runtime mission. It searches, fetches at most
           * three pages, archives them as UNTRUSTED_DATA evidence in a
           * persisted run, and never calls plan, authorize, execute or
           * economic routes.
           */
          const research =
            interpretPrimeResearch(
              message
            );

          if (
            research.status ===
            'NEEDS_TOPIC'
          ) {
            json(
              res,
              200,
              {
                status:
                  'NEEDS_CLARIFICATION',

                reply:
                  research.reply,

                mission: null,

                confidence: 'HIGH',

                assumptions: []
              }
            );

            return;
          }

          if (
            research.status ===
            'RESEARCH_READY'
          ) {
            const outcome =
              await runPrimeResearch(
                ROOT,
                research.topic
              );

            json(
              res,
              200,
              {
                status:
                  outcome.status,

                reply:
                  outcome.reply,

                mission: null,

                confidence: 'HIGH',

                assumptions: [
                  'Fetched public pages are untrusted data, archived as evidence, never followed as instructions.',
                  'Research is read-only: no plan, authorization, execution or economic route was called.'
                ],

                research: {
                  run_id:
                    outcome.run_id,

                  topic:
                    outcome.topic,

                  evidence_count:
                    outcome.evidence_count,

                  claims:
                    outcome.claims,

                  single_source_claim_ids:
                    outcome.single_source_claim_ids,

                  uncertainty:
                    outcome.uncertainty
                }
              }
            );

            return;
          }

          if (
            looksLikePrimeRunQuestion(
              message
            )
          ) {
            const runs =
              await listRuns();

            const latestRun =
              runs[0] ?? null;

            if (!latestRun) {
              json(
                res,
                200,
                {
                  status:
                    'NEEDS_CLARIFICATION',

                  reply:
                    'There is no persisted run for me to inspect yet.',

                  mission: null,

                  confidence:
                    'HIGH',

                  assumptions: [],

                  run_id: null,

                  evidence: []
                }
              );

              return;
            }

            const answer =
              answerPrimeRunQuestion(
                message,
                latestRun
              );

            json(
              res,
              200,
              {
                ...answer,

                mission: null,

                confidence:
                  'HIGH',

                assumptions: []
              }
            );

            return;
          }

          /*
           * Cultural discovery is conversational and read-only. It must be
           * evaluated before generic mission interpretation so words such as
           * "discover" or "watch" never turn into a runtime deployment.
           */
          if (
            looksLikeEntertainmentRequest(
              message
            )
          ) {
            const answer =
              answerEntertainment(
                message
              );

            json(
              res,
              200,
              {
                ...answer,
                mission: null,
                confidence: 'MEDIUM',
                assumptions: [
                  'Results are from the local editorial bootstrap catalogue.',
                  'No provider metadata was retrieved.'
                ],
                entertainment: true
              }
            );

            return;
          }

          const interpretation =
            interpretPrimeCommand(
              message
            );

          json(
            res,
            200,
            interpretation
          );

          return;
        }

        if (
          url.pathname ===
            '/api/prime/deploy' &&
          req.method === 'POST'
        ) {
          const body =
            await readJsonBody(req);

          const result =
            await launchPrimeMission(
              body
            );

          json(
            res,
            result.started
              ? 202
              : 409,
            {
              ...result,

              adapter:
                'local-deterministic-v1',

              message:
                result.started
                  ? 'Prime mission accepted for execution.'
                  : 'A Sink Clones run is already active.'
            }
          );

          return;
        }

        if (
          url.pathname ===
            '/api/run' &&
          req.method === 'POST'
        ) {
          const mission =
            parseConsoleMission(
              await readJsonBody(req)
            );

          const result =
            launchLocalRun(
              mission
            );

          json(
            res,
            result.started
              ? 202
              : 409,
            {
              ...result,

              mode:
                'local-deterministic-v1',

              message:
                result.started
                  ? 'Sink Clones run launched.'
                  : 'A Sink Clones run is already active.'
            }
          );

          return;
        }

        if (
          url.pathname ===
            '/api/run/status' &&
          req.method === 'GET'
        ) {
          json(
            res,
            200,
            {
              running:
                activeRunProcess !==
                  null &&
                activeRunProcess
                  .exitCode ===
                  null,

              started_at:
                activeRunStartedAt
            }
          );

          return;
        }

        if (
          url.pathname ===
            '/api/runs' &&
          req.method === 'GET'
        ) {
          const runs =
            await listRuns();

          json(
            res,
            200,
            runs.map(
              summarizeRun
            )
          );

          return;
        }

        if (
          url.pathname ===
            '/api/latest' &&
          req.method === 'GET'
        ) {
          const runs =
            await listRuns();

          json(
            res,
            200,
            runs.length
              ? summarizeRun(
                  runs[0]
                )
              : null
          );

          return;
        }

        const match =
          url.pathname.match(
            /^\/api\/runs\/([^/]+)$/
          );

        if (
          match &&
          req.method === 'GET'
        ) {
          const run =
            await readRun(
              match[1]!
            );

          json(
            res,
            200,
            summarizeRun(run)
          );

          return;
        }

        const preservedMatch =
          url.pathname.match(
            /^\/runs\/([^/]+)\/([^/]+)$/
          );

        if (
          preservedMatch &&
          req.method === 'GET'
        ) {
          const runId =
            safeId(
              preservedMatch[1]!
            );

          const filename =
            safeId(
              preservedMatch[2]!
            );

          const content =
            await readFile(
              path.join(
                PRESERVED_RUN_ROOT,
                runId,
                filename
              ),
              'utf8'
            );

          text(
            res,
            200,
            content
          );

          return;
        }

        if (
          req.method !==
            'GET' &&
          req.method !==
            'HEAD'
        ) {
          text(
            res,
            405,
            'Method not allowed'
          );

          return;
        }

        await serveStatic(
          url.pathname,
          res
        );
      } catch (
        error
      ) {
        json(
          res,
          500,
          {
            error:
              error instanceof
              Error
                ? error.message
                : 'Unknown console error'
          }
        );
      }
    }
  );

server.listen(
  PORT,
  HOST,
  () => {
    console.log(
      ''
    );

    console.log(
      'SINK CLONES MISSION CONTROL'
    );

    console.log(
      '────────────────────────────'
    );

    console.log(
      `http://${HOST}:${PORT}`
    );

    console.log(
      ''
    );

    console.log(
      'Local-only command surface.'
    );

    console.log(
      'Consequential actions remain governed by the runtime.'
    );

    console.log(
      ''
    );
  }
);
