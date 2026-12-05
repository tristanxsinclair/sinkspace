import {
  appendFile,
  mkdir,
  readFile
} from 'node:fs/promises';

import { join } from 'node:path';

import {
  ConstitutionalPlanStore
} from './constitutional-plan-store.js';

import {
  createFounderAuthorization,
  type FounderAuthorization
} from './founder-authorization.js';

import {
  FounderAuthorizationStore
} from './founder-authorization-store.js';

import {
  authorizationMessage,
  MAX_AUTH_TTL_MS,
  verifySignature,
  type Authorization,
  type SignedFields
} from './operator-identity.js';

import {
  EconomicLoopStore
} from './economic-loop.js';

const MAX_SKEW_MS = 5_000;

/** Append-only record of consumed (operator_id, nonce) pairs. Replay across process restarts is refused. */
const NONCE_LEDGER = '.sink/lake-yange/authorizations/used-nonces.jsonl';

/**
 * The exact plan facts a founder signature covers. The signer (clones:authorize)
 * builds this object from the loaded plan; verification rebuilds it from the plan
 * on disk, so a signature can never be detached from the plan it authorizes.
 */
export function planAuthorizationParams(plan: {
  mandate_id: string;
  plan_id: string;
  proposal_id: string;
  proposal_digest: string;
  target_system: string;
  objective: string;
}): Record<string, string> {
  return {
    mandate_id: plan.mandate_id,
    plan_id: plan.plan_id,
    proposal_id: plan.proposal_id,
    proposal_digest: plan.proposal_digest,
    target_system: plan.target_system,
    objective: plan.objective
  };
}

/**
 * Public key resolution against the OPERATOR ENROLMENT REGISTRY (the economic
 * event log). Never trusts a key supplied by the request or the record.
 * Unknown operator, revoked operator or an unreadable registry all resolve to
 * null and the caller must fail closed.
 */
export function registryKeyResolver(
  repositoryRoot: string
): (operatorId: string) => Promise<string | null> {
  return async (operatorId: string): Promise<string | null> => {
    try {
      const store = new EconomicLoopStore(repositoryRoot, {
        resolveOpportunity: async () => null
      });
      const state = await store.load();
      const operator = state.operators.get(operatorId);
      if (!operator || operator.revoked_seq !== null) return null;
      return operator.public_key;
    } catch {
      return null;
    }
  };
}

async function defaultNonceConsumed(
  repositoryRoot: string,
  operatorId: string,
  nonce: string
): Promise<boolean> {
  let raw: string;
  try {
    raw = await readFile(join(repositoryRoot, NONCE_LEDGER), 'utf8');
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error as NodeJS.ErrnoException).code === 'ENOENT'
    ) {
      return false;
    }
    throw error;
  }
  return raw.split('\n').some(line => {
    if (line.trim() === '') return false;
    try {
      const entry = JSON.parse(line) as { operator_id?: string; nonce?: string };
      return entry.operator_id === operatorId && entry.nonce === nonce;
    } catch {
      return false;
    }
  });
}

async function defaultRecordNonce(
  repositoryRoot: string,
  operatorId: string,
  nonce: string,
  at: string
): Promise<void> {
  const file = join(repositoryRoot, NONCE_LEDGER);
  await mkdir(join(repositoryRoot, '.sink/lake-yange/authorizations'), {
    recursive: true,
    mode: 0o700
  });
  await appendFile(
    file,
    `${JSON.stringify({ operator_id: operatorId, nonce, at })}\n`,
    { mode: 0o600 }
  );
}

export interface ConstitutionalAuthorizationOptions {
  now?: Date;

  /** Defaults to the operator enrolment registry resolver. */
  resolveKey?: (operatorId: string) => Promise<string | null>;

  /** Defaults to the append-only nonce ledger under .sink. */
  nonceConsumed?: (operatorId: string, nonce: string) => Promise<boolean>;

  recordNonce?: (
    operatorId: string,
    nonce: string,
    at: string
  ) => Promise<void>;
}

export interface ConstitutionalAuthorizationResult {
  authorization:
    FounderAuthorization;

  engineering_executed:
    false;

  authorization_consumed:
    false;
}

/**
 * Record a founder authorization for a PENDING constitutional plan.
 *
 * The caller MUST supply a signed Authorization with operation AUTHORIZE_PLAN,
 * action_id bound to the plan id and scope_hash bound to the plan's proposal
 * digest. The signature is verified against the operator's enrolled public key;
 * expired signatures and reused nonces are refused. No signature, no authority.
 */
export async function authorizeConstitutionalPlan(
  repositoryRoot: string,
  planId: string,
  authorization: Authorization,
  options: ConstitutionalAuthorizationOptions = {}
): Promise<ConstitutionalAuthorizationResult> {
  const planStore = new ConstitutionalPlanStore(
    `${repositoryRoot}/.sink/lake-yange/pending-plans`
  );

  const authorizationStore = new FounderAuthorizationStore(
    `${repositoryRoot}/.sink/lake-yange/authorizations`
  );

  /*
   * load() independently recomputes the
   * proposal digest. A modified plan cannot
   * cross this boundary.
   */
  const plan = await planStore.load(planId);

  if (plan.status !== 'PENDING') {
    throw new Error(
      `CONSTITUTIONAL_PLAN_NOT_PENDING:${plan.status}`
    );
  }

  if (plan.execution_authority !== false) {
    throw new Error(
      'PENDING_PLAN_HAS_EXECUTION_AUTHORITY'
    );
  }

  /*
   * A Founder authorization is an irreversible capability. New authority may
   * only be issued for a plan that already freezes the exact local operation
   * and its safety limits. Legacy plans remain readable history but cannot
   * mint fresh execution authority.
   */
  if (!plan.engineering_spec) {
    throw new Error(
      'CONSTITUTIONAL_ENGINEERING_SPEC_REQUIRED_FOR_AUTHORIZATION'
    );
  }

  /*
   * The signed authorization must be bound to exactly this plan.
   */
  if (authorization.operation !== 'AUTHORIZE_PLAN') {
    throw new Error(
      `AUTHORIZATION_OPERATION_MISMATCH:${authorization.operation}`
    );
  }

  if (authorization.action_id !== plan.plan_id) {
    throw new Error(
      'AUTHORIZATION_PLAN_MISMATCH'
    );
  }

  if (authorization.scope_hash !== plan.proposal_digest) {
    throw new Error(
      'AUTHORIZATION_SCOPE_MISMATCH'
    );
  }

  const resolveKey =
    options.resolveKey ??
    registryKeyResolver(repositoryRoot);

  const publicKey = await resolveKey(authorization.operator_id);

  if (!publicKey) {
    throw new Error(
      `AUTHORIZATION_OPERATOR_UNKNOWN_OR_REVOKED:${authorization.operator_id}`
    );
  }

  const now = options.now ?? new Date();
  const at = now.getTime();
  const signedAt = Date.parse(authorization.signed_at);
  const validUntil = Date.parse(authorization.valid_until);

  if (signedAt > at + MAX_SKEW_MS) {
    throw new Error(
      'AUTHORIZATION_DATED_IN_FUTURE'
    );
  }

  if (validUntil <= at) {
    throw new Error(
      'AUTHORIZATION_EXPIRED'
    );
  }

  if (validUntil - signedAt > MAX_AUTH_TTL_MS) {
    throw new Error(
      'AUTHORIZATION_TTL_EXCEEDS_MAXIMUM'
    );
  }

  const nonceConsumed =
    options.nonceConsumed ??
    ((operatorId: string, nonce: string) =>
      defaultNonceConsumed(repositoryRoot, operatorId, nonce));

  if (await nonceConsumed(authorization.operator_id, authorization.nonce)) {
    throw new Error(
      'AUTHORIZATION_NONCE_REUSED'
    );
  }

  const params = planAuthorizationParams(plan);
  const { signature, ...fields } = authorization;

  if (
    !verifySignature(
      publicKey,
      authorizationMessage(fields as SignedFields, params),
      signature
    )
  ) {
    throw new Error(
      'AUTHORIZATION_SIGNATURE_INVALID'
    );
  }

  const recordNonce =
    options.recordNonce ??
    ((operatorId: string, nonce: string, at: string) =>
      defaultRecordNonce(repositoryRoot, operatorId, nonce, at));

  await recordNonce(authorization.operator_id, authorization.nonce, now.toISOString());

  /*
   * Deterministic authorization ID + wx means
   * the same plan cannot receive a second
   * independent authorization artifact.
   */
  const authorizationArtifact = createFounderAuthorization({
    mandate_id: plan.mandate_id,
    plan_id: plan.plan_id,
    proposal_id: plan.proposal_id,
    proposal_digest: plan.proposal_digest,
    target_system: plan.target_system,
    objective: plan.objective
  });

  await authorizationStore.create(authorizationArtifact);

  return {
    authorization: authorizationArtifact,
    engineering_executed: false,
    authorization_consumed: false
  };
}

export function constitutionalAuthorizationReply(
  result:
    ConstitutionalAuthorizationResult
): string {
  const authorization = result.authorization;

  return [
    'FOUNDER_AUTHORIZATION_RECORDED',
    `Authorization: ${authorization.authorization_id}`,
    `Mandate: ${authorization.mandate_id}`,
    `Plan: ${authorization.plan_id}`,
    `Proposal: ${authorization.proposal_id}`,
    `Proposal digest: ${authorization.proposal_digest}`,
    '',
    'Authority: BOUNDED_ENGINEERING_ONLY',
    `Execution limit: ${authorization.execution_limit}`,
    `Executions consumed: ${authorization.executions_consumed}`,
    '',
    'Permitted:',
    ...authorization
      .permitted_operations
      .map(
        value =>
          `- ${value}`
      ),
    '',
    'Prohibited:',
    ...authorization
      .prohibited_operations
      .map(
        value =>
          `- ${value}`
      ),
    '',
    'Engineering execution occurred: NO',
    'Authorization consumed: NO',
    '',
    'This authorization is bound to the plan’s frozen engineering specification.',
    'It can be consumed only once, after local-runtime preflight and an immutable execution claim.',
    `Execute it from the terminal: npm run clones:execute -- ${authorization.authorization_id}`
  ].join('\n');
}
