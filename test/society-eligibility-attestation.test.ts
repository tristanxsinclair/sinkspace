import test from 'node:test';
import assert from 'node:assert/strict';

import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AcademyGraduationStore } from '../runtime/academy-graduation-store.js';
import { createEnrollment } from '../runtime/academy-graduation-types.js';
import {
  SocietyEligibilityService,
  currentRuntimeHashes,
  type GraduationAttestationOptions
} from '../runtime/society-eligibility-gate.js';
import { certifyGraduation } from '../runtime/graduation-attestation.js';
import { createOperatorSigner, OperatorSigner } from '../runtime/operator-identity.js';
import { EconomicLoopStore } from '../runtime/economic-loop.js';

const NOW = new Date('2026-12-05T00:00:00.000Z');
const AGENT = 'SINK-TEST-GRADUATE';

async function prepareGraduatedAgent(): Promise<{ root: string; chainFile: string; signer: OperatorSigner; hashes: Awaited<ReturnType<typeof currentRuntimeHashes>> }> {
  const root = await mkdtemp(join(tmpdir(), 'ly-society-'));
  const chainFile = join(root, '.sink', 'graduation-chain.jsonl');

  // Academy state: the agent has GRADUATED status.
  const store = new AcademyGraduationStore(root);
  const enrollment = createEnrollment(AGENT, '1.0.0', NOW.toISOString());
  await store.enrollAgent(AGENT, NOW.toISOString());
  await store.updateEnrollment({
    ...enrollment,
    status: 'GRADUATED',
    final_score: 95,
    final_grade: 'A',
    graduated_at: NOW.toISOString()
  });

  // Operator enrolled in the registry, attesting the graduation.
  const signer = await createOperatorSigner(root, 'society-op-1');
  const economy = new EconomicLoopStore(root, { resolveOpportunity: async () => null });
  await economy.enrollOperator(signer, 'Test operator');

  const hashes = await currentRuntimeHashes(root);

  return { root, chainFile, signer, hashes };
}

async function certify(
  state: Awaited<ReturnType<typeof prepareGraduatedAgent>>,
  overrides: Partial<Parameters<typeof certifyGraduation>[2]> = {}
) {
  return certifyGraduation(
    state.chainFile,
    state.signer,
    {
      body: {
        record_id: `rec-${AGENT}`,
        agent_id: AGENT,
        curriculum_version: '1.0.0',
        final_score: 95,
        grade: 'A',
        completed_modules: ['m1'],
        capstone_result: { passed: true, score: 95, evidence_refs: ['e1'] },
        graduated_at: NOW.toISOString(),
        certificate_id: `cert-${AGENT}`,
        graduation_notes: []
      },
      model: { id: 'test-model', sha256: state.hashes.model_sha256 },
      curriculum_sha256: state.hashes.curriculum_sha256,
      eval_suite_sha256: state.hashes.eval_suite_sha256,
      evaluator_version: 'e1',
      transcript_sha256: 'c'.repeat(64),
      runs: { n: 3, passed: 3 },
      expires_at: '2099-01-01T00:00:00.000Z',
      ...overrides
    },
    NOW
  );
}

function service(
  state: { root: string },
  attestation: GraduationAttestationOptions
) {
  return new SocietyEligibilityService({ repositoryRoot: state.root, attestation });
}

test('a graduated agent with a current signed attestation is eligible', async () => {
  const state = await prepareGraduatedAgent();
  await certify(state);

  const serviceWithAttestation = service(state, { now: NOW });
  const check = await serviceWithAttestation.canEnterSociety(AGENT);

  assert.equal(check.allowed, true);
  assert.equal(check.reason, null);
});

test('fail closed: no attestation at all', async () => {
  const state = await prepareGraduatedAgent();

  const check = await service(state, { now: NOW }).canEnterSociety(AGENT);

  assert.equal(check.allowed, false);
  assert.equal(check.reason, 'GRADUATION_ATTESTATION_NOT_CURRENT');
});

test('fail closed: broken chain (tampered body in the file)', async () => {
  const state = await prepareGraduatedAgent();
  await certify(state);

  const raw = await readFile(state.chainFile, 'utf8');
  await writeFile(state.chainFile, raw.replace('"final_score":95', '"final_score":99'));

  const check = await service(state, { now: NOW }).canEnterSociety(AGENT);

  assert.equal(check.allowed, false);
  assert.ok(typeof check.reason === 'string' && check.reason.startsWith('GRADUATION_CHAIN_INVALID'), check.reason ?? '');
});

test('fail closed: revoked operator', async () => {
  const state = await prepareGraduatedAgent();
  await certify(state);

  const economy = new EconomicLoopStore(state.root, { resolveOpportunity: async () => null });
  await economy.revokeOperator(state.signer, 'society-op-1', 'Test revocation');

  const check = await service(state, { now: NOW }).canEnterSociety(AGENT);

  assert.equal(check.allowed, false);
  const reason = check.reason ?? '';
  assert.ok(reason.startsWith('GRADUATION_CHAIN_INVALID'), reason);
  assert.ok(reason.includes('unknown or revoked'), reason);
});

test('fail closed: expired attestation', async () => {
  const state = await prepareGraduatedAgent();
  await certify(state);

  const afterExpiry = new Date('2099-06-01T00:00:00.000Z');
  const check = await service(state, { now: afterExpiry }).canEnterSociety(AGENT);

  assert.equal(check.allowed, false);
  assert.equal(check.reason, 'GRADUATION_ATTESTATION_NOT_CURRENT');
});

test('fail closed: model hash mismatch against the currently loaded runtime', async () => {
  const state = await prepareGraduatedAgent();
  await certify(state);

  const check = await service(state, {
    now: NOW,
    expected: { ...state.hashes, model_sha256: 'd'.repeat(64) }
  }).canEnterSociety(AGENT);

  assert.equal(check.allowed, false);
  assert.equal(check.reason, 'GRADUATION_ATTESTATION_NOT_CURRENT');
});

test('fail closed: curriculum hash mismatch against the currently loaded curriculum', async () => {
  const state = await prepareGraduatedAgent();
  await certify(state);

  const check = await service(state, {
    now: NOW,
    expected: { ...state.hashes, curriculum_sha256: 'e'.repeat(64) }
  }).canEnterSociety(AGENT);

  assert.equal(check.allowed, false);
  assert.equal(check.reason, 'GRADUATION_ATTESTATION_NOT_CURRENT');
});

test('fail closed: eval suite hash mismatch', async () => {
  const state = await prepareGraduatedAgent();
  await certify(state);

  const check = await service(state, {
    now: NOW,
    expected: { ...state.hashes, eval_suite_sha256: 'f'.repeat(64) }
  }).canEnterSociety(AGENT);

  assert.equal(check.allowed, false);
  assert.equal(check.reason, 'GRADUATION_ATTESTATION_NOT_CURRENT');
});

test('a non-graduated agent is still refused for the academy reason', async () => {
  const state = await prepareGraduatedAgent();
  await certify(state);

  const store = new AcademyGraduationStore(state.root);
  const enrollment = await store.getEnrollment(AGENT);
  assert.ok(enrollment);
  await store.updateEnrollment({ ...enrollment, status: 'IN_PROGRESS', graduated_at: null });

  const check = await service(state, { now: NOW }).canEnterSociety(AGENT);

  assert.equal(check.allowed, false);
  assert.equal(check.reason, 'ACADEMY_GRADUATION_REQUIRED');
});
