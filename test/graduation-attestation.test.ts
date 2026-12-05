import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createOperatorSigner } from '../runtime/operator-identity.js';
import { certifyGraduation, verifyChain } from '../runtime/graduation-attestation.js';

const h = (c: string) => c.repeat(64);
const input = (agent: string) => ({
  body: {
    record_id: `rec-${agent}`, agent_id: agent, curriculum_version: '1.0.0',
    final_score: 95, grade: 'A' as const, completed_modules: ['m1'],
    capstone_result: { passed: true, score: 95, evidence_refs: ['e1'] },
    graduated_at: '2026-12-05T00:00:00.000Z', certificate_id: `cert-${agent}`, graduation_notes: []
  },
  model: { id: 'test-model', sha256: h('a') },
  curriculum_sha256: h('b'), eval_suite_sha256: h('c'),
  evaluator_version: 'e1', transcript_sha256: h('d'),
  runs: { n: 3, passed: 3 }, expires_at: '2027-12-05T00:00:00.000Z'
});

test('chain verifies, then detects tampering and unknown operators', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'grad-'));
  const file = join(dir, 'chain.jsonl');
  const signer = await createOperatorSigner(dir, 'test-operator');
  const now = new Date('2026-12-05T00:00:00.000Z');
  const key = (id: string) => (id === 'test-operator' ? signer.public_key : null);

  await certifyGraduation(file, signer, input('agent-1'), now);
  await certifyGraduation(file, signer, input('agent-2'), now);
  assert.equal((await verifyChain(file, key)).valid, true);

  assert.equal((await verifyChain(file, () => null)).valid, false); // revoked or unknown

  const raw = await readFile(file, 'utf8');
  await writeFile(file, raw.replace('"final_score":95', '"final_score":99'));
  assert.equal((await verifyChain(file, key)).valid, false); // tampered
});
