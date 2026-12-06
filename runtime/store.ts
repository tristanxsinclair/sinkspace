import { mkdir, readFile, readdir, rename, writeFile, lstat, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Id, RunSchema, ReceiptSchema, type Run, type Task, type Receipt } from './contracts.js';
import { canonical, ControlError, hash } from './security.js';
export interface RunStore { save(run: Run): Promise<void>; get(id: string): Promise<Run>; list(): Promise<Run[]>; seal(receipt: Receipt): Promise<void> }
export function receiptDigest(receipt: Receipt): string { const {hash: _digest, ...payload} = receipt; void _digest; return hash(payload); }
export function verifyReceipt(receipt: Receipt): void {
  ReceiptSchema.parse(receipt);
  if (receiptDigest(receipt) !== receipt.hash) throw new ControlError('RECEIPT_TAMPERED');
  const artifacts = new Map(receipt.artifacts_created.map(a => [a.artifact_id,a]));
  const evidence = new Map(receipt.evidence.map(e => [e.evidence_id,e]));
  if (artifacts.size !== receipt.artifacts_created.length || evidence.size !== receipt.evidence.length || new Set(receipt.claims.map(c=>c.claim_id)).size !== receipt.claims.length) throw new ControlError('DUPLICATE_EVIDENCE_ID');
  for (const a of artifacts.values()) if (hash(a.content) !== a.sha256) throw new ControlError('ARTIFACT_TAMPERED');
  for (const e of evidence.values()) {
    const a = artifacts.get(e.artifact_id);
    if (!a || a.agent_id !== e.agent_id || a.task_id !== e.task_id || e.commit_sha !== receipt.commit_sha) throw new ControlError('EVIDENCE_MISMATCH');
  }
  const memories = receipt.memories ?? [];
  const memoryById = new Map(memories.map(item => [item.id, item]));
  if (memoryById.size !== memories.length) throw new ControlError('DUPLICATE_MEMORY_ID');
  const agents = new Set(receipt.agent_configs.map(agent => agent.id));
  for (const item of memories) {
    const sourceAgent = item.source.startsWith('agent:') ? item.source.slice('agent:'.length) : '';
    if (!agents.has(sourceAgent)) throw new ControlError('MEMORY_AGENT_MISMATCH');
    if (item.scope !== `run:${receipt.run_id}` && item.scope !== `agent:${sourceAgent}:run:${receipt.run_id}`) {
      throw new ControlError('MEMORY_SCOPE_MISMATCH');
    }
    if (item.provenance.some(id => !evidence.has(id))) throw new ControlError('MEMORY_PROVENANCE_MISMATCH');
    if (item.supersedes !== null) {
      const prior = memoryById.get(item.supersedes);
      if (!prior || prior.id === item.id || prior.kind !== item.kind || prior.scope !== item.scope) {
        throw new ControlError('MEMORY_SUPERSESSION_MISMATCH');
      }
    }
  }
  const capabilityIds = new Set(receipt.agent_configs.flatMap(agent => agent.capabilities));
  const tasks = new Map((receipt.tasks ?? []).map(task => [task.task_id, task]));
  if (tasks.size !== (receipt.tasks ?? []).length) throw new ControlError('DUPLICATE_TASK_ID');
  for (const task of tasks.values()) {
    if (task.run_id !== receipt.run_id || !agents.has(task.assigned_agent)) throw new ControlError('RECEIPT_TASK_MISMATCH');
  }
  for (const event of receipt.actions_taken) {
    let task: Task | undefined;
    if (event.task_id !== null && tasks.size) {
      task = tasks.get(event.task_id);
      if (!task) throw new ControlError('EVENT_TASK_MISMATCH');
    }
    if (event.type === 'CAPABILITY_EXECUTED' || event.type === 'CAPABILITY_FAILED') {
      const eventAgent = receipt.agent_configs.find(agent => agent.id === event.agent_id);
      if (
        !event.capability_id ||
        !capabilityIds.has(event.capability_id) ||
        !eventAgent?.capabilities.includes(event.capability_id) ||
        task && (
          task.assigned_agent !== event.agent_id ||
          task.capability_requirements && !task.capability_requirements.includes(event.capability_id)
        )
      ) {
        throw new ControlError('CAPABILITY_AUDIT_MISMATCH');
      }
    }
    if ((event.evidence_ids ?? []).some(id => {
      const item = evidence.get(id);
      return !item || item.agent_id !== event.agent_id || item.task_id !== event.task_id;
    })) throw new ControlError('EVENT_EVIDENCE_MISMATCH');
    if (event.type === 'MEMORY_UPDATED') {
      const memory = event.memory_id ? memoryById.get(event.memory_id) : undefined;
      if (
        !memory ||
        memory.source !== `agent:${event.agent_id}` ||
        task && task.assigned_agent !== event.agent_id ||
        (event.evidence_ids ?? []).some(id => !memory.provenance.includes(id))
      ) {
        throw new ControlError('MEMORY_AUDIT_MISMATCH');
      }
    }
  }
  const miningReceipt =
    receipt.mission !== undefined &&
    receipt.mission !== null &&
    'miner' in receipt.mission;

  for (const c of receipt.claims) {
    if (
      c.evidence_ids.some(
        id => !evidence.has(id)
      )
    ) {
      throw new ControlError(
        'MISSING_EVIDENCE'
      );
    }

    if (
      receipt.final_status === 'COMPLETED' &&
      c.classification === 'KNOWN'
    ) {
      if (miningReceipt) {
        if (
          c.agent_id !== 'SINK-06' ||
          c.predicate !== null ||
          c.evidence_ids.length === 0
        ) {
          throw new ControlError(
            'UNSUPPORTED_CLAIM'
          );
        }

        for (const evidenceId of c.evidence_ids) {
          const item =
            evidence.get(evidenceId);

          if (
            !item ||
            item.agent_id !== 'SINK-06' ||
            item.tool !== 'system_probe' ||
            item.source !== 'host:system_probe'
          ) {
            throw new ControlError(
              'UNSUPPORTED_CLAIM'
            );
          }
        }
      } else if (
        !c.predicate ||
        c.evidence_ids.length === 0
      ) {
        throw new ControlError(
          'UNSUPPORTED_CLAIM'
        );
      } else if (
        c.predicate.kind === 'EVIDENCE_SOURCE_EQUALS'
      ) {
        if (
          c.predicate.path !== 'evidence.source' ||
          c.predicate.key !== null ||
          !c.predicate.expected ||
          c.evidence_ids.some(
            id =>
              evidence.get(id)?.source !==
              c.predicate!.expected
          )
        ) {
          throw new ControlError(
            'UNSUPPORTED_CLAIM'
          );
        }
      }
    }
  }

  for (
    const entry
    of receipt.blackboard_entries ?? []
  ) {
    if (
      entry.run_id !== receipt.run_id
    ) {
      throw new ControlError(
        'BLACKBOARD_RUN_MISMATCH'
      );
    }

    if (
      entry.kind === 'FACT' &&
      entry.evidence_ids.length === 0
    ) {
      throw new ControlError(
        'BLACKBOARD_FACT_REQUIRES_EVIDENCE'
      );
    }

    if (
      entry.evidence_ids.some(
        id => !evidence.has(id)
      )
    ) {
      throw new ControlError(
        'BLACKBOARD_EVIDENCE_MISMATCH'
      );
    }
  }
  for (const v of receipt.verification) {
    if (v.evidence_ids.some(id=>!evidence.has(id) || evidence.get(id)!.agent_id!==v.agent_id)) throw new ControlError('VERIFIER_EVIDENCE_MISMATCH');
    if (!receipt.agent_configs.some(a=>a.id===v.agent_id && a.version===v.agent_version)) throw new ControlError('VERIFIER_VERSION_MISMATCH');
  }
  if (receipt.final_status === 'COMPLETED') {
    const audit = receipt.verification.find(v=>v.agent_id === 'SINK-03');
    const red = receipt.verification.find(v=>v.agent_id === 'RED-SINK');
    if (!audit || !red || ![audit,red].every(v=>['PASS','PASS_WITH_LIMITATIONS'].includes(v.verdict))) throw new ControlError('UNVERIFIED_COMPLETION');
    const known = receipt.claims.filter(c=>c.classification === 'KNOWN');

    const isRevenueDiscover =
      !!receipt.mission &&
      'cash_target_aud' in receipt.mission &&
      receipt.mission.mode === 'DISCOVER';

    const isRevenueValidate =
      !!receipt.mission &&
      'cash_target_aud' in receipt.mission &&
      receipt.mission.mode === 'VALIDATE';

    const isRevenuePreOperate =
      isRevenueDiscover ||
      isRevenueValidate;

    /*
     * Discovery workflows may legitimately complete with zero KNOWN claims.
     *
     * That is not a relaxation of verifier independence. If either workflow
     * does emit a KNOWN claim, both SINK-03 and RED-SINK must still have
     * independently checked it and neither verifier may own the claim.
     *
     * Gold Rush is identified structurally from its mission rather than by
     * accepting arbitrary claimless workflows.
     */
    const isGoldRushDiscover =
      !!receipt.mission &&
      'horizon_days' in receipt.mission &&
      'target_categories' in receipt.mission &&
      receipt.mission.mode === 'DISCOVER';

    const isDiscoveryWorkflow =
      isRevenueDiscover ||
      isGoldRushDiscover;

    if (!receipt.artifacts_created.length) {
      throw new ControlError('UNVERIFIED_COMPLETION');
    }

    /*
     * DISCOVER and VALIDATE are pre-operation modes.
     * Neither may complete with customer actions or economic output.
     */
    if (isRevenuePreOperate) {
      const ledger = receipt.revenue_ledger;

      if (
        !ledger ||
        ledger.gross_revenue_aud !== 0 ||
        ledger.net_cash_aud !== 0 ||
        ledger.customers_won !== 0 ||
        ledger.actions_taken !== 0
      ) {
        throw new ControlError('UNVERIFIED_COMPLETION');
      }
    }

    if (isDiscoveryWorkflow) {
      /*
       * DISCOVER is allowed to complete without KNOWN claims.
       *
       * Absence of a defensible KNOWN claim is itself a valid bounded
       * discovery result. UNKNOWN and NEEDS_VERIFICATION must not be promoted
       * merely to satisfy receipt sealing.
       *
       * If DISCOVER does emit KNOWN claims, normal verifier independence
       * still applies to every such claim.
       */
      if (
        known.some(
          c =>
            c.agent_id === audit.agent_id ||
            c.agent_id === red.agent_id ||
            !audit.checked_claim_ids.includes(c.claim_id) ||
            !red.checked_claim_ids.includes(c.claim_id)
        )
      ) {
        throw new ControlError('INDEPENDENCE_REQUIRED');
      }
    } else if (
      !known.length ||
      known.some(
        c =>
          c.agent_id === audit.agent_id ||
          c.agent_id === red.agent_id ||
          !audit.checked_claim_ids.includes(c.claim_id) ||
          !red.checked_claim_ids.includes(c.claim_id)
      )
    ) {
      throw new ControlError('INDEPENDENCE_REQUIRED');
    }
  }
}
export class FileRunStore implements RunStore {
  private readonly writes = new Map<string, Promise<void>>();
    private readonly directory: string;

  constructor(directory: string) {
    this.directory = directory;
  }
  private async init(): Promise<void> {
    await mkdir(this.directory, {recursive:true,mode:0o700});
    if ((await lstat(this.directory)).isSymbolicLink()) throw new ControlError('STORE_SYMLINK');
  }
  async save(run: Run): Promise<void> {
    const snapshot = RunSchema.parse(structuredClone(run));
    const id = Id.parse(snapshot.run_id);
    const previous = this.writes.get(id) ?? Promise.resolve();
    const write = previous.catch(() => undefined).then(async () => {
      await this.init();
      const path = join(this.directory,`${id}.json`);
      const temporaryPath = `${path}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporaryPath,canonical(snapshot),{flag:'wx',mode:0o600});
        await rename(temporaryPath,path);
      } finally {
        await rm(temporaryPath,{force:true});
      }
    });
    this.writes.set(id,write);
    try {
      await write;
    } finally {
      if (this.writes.get(id) === write) this.writes.delete(id);
    }
  }
  async get(id: string): Promise<Run> {
    const run = RunSchema.parse(JSON.parse(await readFile(join(this.directory,`${Id.parse(id)}.json`),'utf8')));
    if (run.run_id !== id) throw new ControlError('RUN_ID_MISMATCH');
    if (run.receipt) verifyReceipt(run.receipt);
    return run;
  }
  async list(): Promise<Run[]> {
    await this.init(); const files = (await readdir(this.directory)).filter(f=>/^[a-zA-Z0-9_-]+\.json$/.test(f));
    return (await Promise.all(files.map(f=>this.get(f.slice(0,-5))))).sort((a,b)=>b.created_at.localeCompare(a.created_at));
  }
  async seal(receipt: Receipt): Promise<void> {
    verifyReceipt(receipt); await this.init();
    const dir = join(this.directory,'receipts'); await mkdir(dir,{recursive:true,mode:0o700});
    await writeFile(join(dir,`${Id.parse(receipt.receipt_id)}.json`),canonical(receipt),{flag:'wx',mode:0o400});
  }
}
export class MemoryRunStore implements RunStore {
  private runs = new Map<string,Run>(); private receipts = new Map<string,Receipt>();
  async save(run: Run): Promise<void> { this.runs.set(run.run_id,structuredClone(RunSchema.parse(run))); }
  async get(id: string): Promise<Run> { const run=this.runs.get(id); if (!run) throw new ControlError('RUN_NOT_FOUND'); return structuredClone(run); }
  async list(): Promise<Run[]> { return structuredClone([...this.runs.values()]); }
  async seal(receipt: Receipt): Promise<void> { verifyReceipt(receipt); if (this.receipts.has(receipt.receipt_id)) throw new ControlError('RECEIPT_EXISTS'); this.receipts.set(receipt.receipt_id,structuredClone(receipt)); }
}
