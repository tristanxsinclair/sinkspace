import test from 'node:test';
import assert from 'node:assert/strict';

import {
  mkdtemp,
  readFile,
  writeFile
} from 'node:fs/promises';

import {
  tmpdir
} from 'node:os';

import {
  join
} from 'node:path';

import {
  createPendingConstitutionalPlan
} from '../runtime/constitutional-plan.js';

import {
  ConstitutionalPlanStore
} from '../runtime/constitutional-plan-store.js';

import {
  authorizeConstitutionalPlan,
  planAuthorizationParams
} from '../runtime/constitutional-authority.js';

import {
  FounderAuthorizationStore
} from '../runtime/founder-authorization-store.js';

import {
  createOperatorSigner,
  OperatorSigner
} from '../runtime/operator-identity.js';

import {
  EconomicLoopStore
} from '../runtime/economic-loop.js';

function planInput() {
  return {
    mandate_id:
      'LY-MANDATE-test',

    proposal_id:
      'LY-PROPOSAL-test',

    title:
      'Constitutional lifecycle',

    objective:
      'Create bounded engineering authority.',

    target_system:
      'STATE_HOUSE_MANDATE_AUTHORITY',

    engineering_spec: {
      schema_version: 1 as const,
      target_path: 'runtime/authority-proof.ts',
      operation: 'CREATE' as const,
      expected_exports: ['authorityProof'],
      verification_commands: ['TYPECHECK'] as ['TYPECHECK'],
      max_files_changed: 1 as const,
      network: false as const,
      credentials: false as const,
      external_messages: false as const,
      deployment: false as const,
      dependency_installation: false as const,
      destructive_operations: false as const
    },

    inspected_state: {
      population: 9,
      generation: 0,
      cognition: 'LOCAL' as const,
      external_model_api: false as const
    }
  };
}

async function preparePlan(prefix: string) {
  const root =
    await mkdtemp(
      join(
        tmpdir(),
        prefix
      )
    );

  const plan =
    createPendingConstitutionalPlan(
      planInput()
    );

  const plans =
    new ConstitutionalPlanStore(
      join(
        root,
        '.sink/lake-yange/pending-plans'
      )
    );

  await plans.create(plan);

  return { root, plan };
}

/** Creates an operator, enrols it in the registry, and returns a signer for plan authorizations. */
async function enrolledOperator(root: string, operatorId: string): Promise<OperatorSigner> {
  const signer = await createOperatorSigner(root, operatorId);
  const store = new EconomicLoopStore(root, { resolveOpportunity: async () => null });
  await store.enrollOperator(signer, 'Test operator');
  return signer;
}

function signAuthorization(
  signer: OperatorSigner,
  plan: ReturnType<typeof createPendingConstitutionalPlan>,
  now = new Date('2026-12-05T00:00:00.000Z')
) {
  return signer.sign({
    operation: 'AUTHORIZE_PLAN',
    action_id: plan.plan_id,
    scope_hash: plan.proposal_digest,
    params: planAuthorizationParams(plan),
    now
  });
}

const NOW = new Date('2026-12-05T00:00:00.000Z');

test(
  'a valid signed authorization records founder authority',
  async () => {
    const { root, plan } = await preparePlan('ly-authority-');
    const signer = await enrolledOperator(root, 'auth-op-1');

    const result =
      await authorizeConstitutionalPlan(
        root,
        plan.plan_id,
        signAuthorization(signer, plan),
        { now: NOW }
      );

    assert.equal(
      result.authorization.plan_id,
      plan.plan_id
    );

    assert.equal(
      result.authorization.proposal_digest,
      plan.proposal_digest
    );

    assert.equal(
      result.authorization.execution_authority,
      true
    );

    assert.equal(
      result.authorization.execution_limit,
      1
    );

    assert.equal(
      result.engineering_executed,
      false
    );

    assert.equal(
      result.authorization_consumed,
      false
    );
  }
);

test(
  'an unsigned (wrong-operation) authorization is rejected',
  async () => {
    const { root, plan } = await preparePlan('ly-authority-unsigned-');
    const signer = await enrolledOperator(root, 'auth-op-2');

    const wrongOperation = signer.sign({
      operation: 'APPROVE_ACTION',
      action_id: plan.plan_id,
      scope_hash: plan.proposal_digest,
      params: planAuthorizationParams(plan),
      now: NOW
    });

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          wrongOperation,
          { now: NOW }
        ),
      /AUTHORIZATION_OPERATION_MISMATCH/
    );
  }
);

test(
  'a tampered authorization (scope or signature altered) is rejected',
  async () => {
    const { root, plan } = await preparePlan('ly-authority-tamper-');
    const signer = await enrolledOperator(root, 'auth-op-3');

    // Scope hash bound to something other than the plan digest.
    const wrongScope = signer.sign({
      operation: 'AUTHORIZE_PLAN',
      action_id: plan.plan_id,
      scope_hash: 'a'.repeat(64),
      params: planAuthorizationParams(plan),
      now: NOW
    });

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          wrongScope,
          { now: NOW }
        ),
      /AUTHORIZATION_SCOPE_MISMATCH/
    );

    // Valid scope, but the signature bytes were altered after signing.
    const authorization = signAuthorization(signer, plan);
    const corrupted = {
      ...authorization,
      signature:
        (authorization.signature[0] === 'A' ? 'B' : 'A') +
        authorization.signature.slice(1)
    };

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          corrupted,
          { now: NOW }
        ),
      /AUTHORIZATION_SIGNATURE_INVALID/
    );
  }
);

test(
  'a signature over different plan facts is rejected',
  async () => {
    const { root, plan } = await preparePlan('ly-authority-facts-');
    const signer = await enrolledOperator(root, 'auth-op-4');

    // Signed over a different objective than the plan on disk carries.
    const forged = signer.sign({
      operation: 'AUTHORIZE_PLAN',
      action_id: plan.plan_id,
      scope_hash: plan.proposal_digest,
      params: { ...planAuthorizationParams(plan), objective: 'A different objective entirely.' },
      now: NOW
    });

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          forged,
          { now: NOW }
        ),
      /AUTHORIZATION_SIGNATURE_INVALID/
    );
  }
);

test(
  'an expired authorization is rejected',
  async () => {
    const { root, plan } = await preparePlan('ly-authority-expired-');
    const signer = await enrolledOperator(root, 'auth-op-5');

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          signAuthorization(signer, plan, new Date('2026-12-04T23:00:00.000Z')),
          { now: NOW }
        ),
      /AUTHORIZATION_EXPIRED/
    );
  }
);

test(
  'a reused nonce is rejected',
  async () => {
    const { root, plan } = await preparePlan('ly-authority-nonce-');
    const signer = await enrolledOperator(root, 'auth-op-6');

    const authorization = signAuthorization(signer, plan);

    await authorizeConstitutionalPlan(
      root,
      plan.plan_id,
      authorization,
      { now: NOW }
    );

    // Same signed authorization replayed: nonce must be refused.
    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          authorization,
          { now: NOW }
        ),
      /AUTHORIZATION_NONCE_REUSED/
    );

    // Even a fresh signature cannot mint a second artifact for the same plan.
    const second = signAuthorization(signer, plan, new Date('2026-12-05T00:01:00.000Z'));

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          second,
          { now: new Date('2026-12-05T00:01:00.000Z') }
        ),
      error =>
        error instanceof Error &&
        'code' in error &&
        error.code === 'EEXIST'
    );
  }
);

test(
  'an unknown or revoked operator cannot authorize a plan',
  async () => {
    const { root, plan } = await preparePlan('ly-authority-unknown-');
    const outsider = await createOperatorSigner(root, 'auth-op-7');

    // Key exists on disk but was never enrolled in the registry.
    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          signAuthorization(outsider, plan),
          { now: NOW }
        ),
      /AUTHORIZATION_OPERATOR_UNKNOWN_OR_REVOKED/
    );

    // Enrolled, then revoked: also refused.
    const insider = await enrolledOperator(root, 'auth-op-8');
    const store = new EconomicLoopStore(root, { resolveOpportunity: async () => null });
    await store.revokeOperator(insider, 'auth-op-8', 'Test revocation');

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          signAuthorization(insider, plan),
          { now: NOW }
        ),
      /AUTHORIZATION_OPERATOR_UNKNOWN_OR_REVOKED/
    );
  }
);

test(
  'tampered pending plan cannot be authorized',
  async () => {
    const { root, plan } = await preparePlan('ly-authority-tamper-plan-');
    const signer = await enrolledOperator(root, 'auth-op-9');

    const directory =
      join(
        root,
        '.sink/lake-yange/pending-plans'
      );

    const path =
      join(
        directory,
        `${plan.plan_id}.json`
      );

    const raw =
      JSON.parse(
        await readFile(
          path,
          'utf8'
        )
      );

    raw.objective =
      'Tampered authority objective';

    await writeFile(
      path,
      `${JSON.stringify(
        raw,
        null,
        2
      )}\n`,
      'utf8'
    );

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          signAuthorization(signer, plan),
          { now: NOW }
        ),
      /CONSTITUTIONAL_PLAN_DIGEST_INVALID/
    );
  }
);

test(
  'tampered authorization is rejected when reopened',
  async () => {
    const { root, plan } = await preparePlan('ly-auth-reopen-');
    const signer = await enrolledOperator(root, 'auth-op-10');

    const result =
      await authorizeConstitutionalPlan(
        root,
        plan.plan_id,
        signAuthorization(signer, plan),
        { now: NOW }
      );

    const directory =
      join(
        root,
        '.sink/lake-yange/authorizations'
      );

    const path =
      join(
        directory,
        `${result.authorization.authorization_id}.json`
      );

    const raw =
      JSON.parse(
        await readFile(
          path,
          'utf8'
        )
      );

    raw.objective =
      'Tampered after Founder authorization';

    await writeFile(
      path,
      `${JSON.stringify(
        raw,
        null,
        2
      )}\n`,
      'utf8'
    );

    const store =
      new FounderAuthorizationStore(
        directory
      );

    await assert.rejects(
      () =>
        store.load(
          result.authorization.authorization_id
        ),
      /FOUNDER_AUTHORIZATION_DIGEST_INVALID/
    );
  }
);

test(
  'legacy plan cannot mint new Founder execution authority',
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'ly-auth-legacy-'));
    const plan = createPendingConstitutionalPlan({
      mandate_id: 'LY-MANDATE-legacy',
      proposal_id: 'LY-PROPOSAL-legacy',
      title: 'Legacy plan',
      objective: 'Historical plan without a frozen engineering spec.',
      target_system: 'STATE_HOUSE_MANDATE_AUTHORITY',
      inspected_state: {
        population: 9,
        generation: 0,
        cognition: 'LOCAL',
        external_model_api: false
      }
    });
    const plans = new ConstitutionalPlanStore(
      join(root, '.sink/lake-yange/pending-plans')
    );
    await plans.create(plan);
    const signer = await enrolledOperator(root, 'auth-op-11');

    await assert.rejects(
      () =>
        authorizeConstitutionalPlan(
          root,
          plan.plan_id,
          signAuthorization(signer, plan),
          { now: NOW }
        ),
      /CONSTITUTIONAL_ENGINEERING_SPEC_REQUIRED_FOR_AUTHORIZATION/
    );
  }
);
