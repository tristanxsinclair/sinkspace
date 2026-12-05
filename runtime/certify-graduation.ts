import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import path from 'node:path';
import { loadOperatorSigner } from './operator-identity.js';
import { AttestationContentSchema, certifyGraduation } from './graduation-attestation.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHAIN = path.join(ROOT, '.sink', 'graduation-chain.jsonl');

const [operatorId, contentPath] = process.argv.slice(2);
if (!operatorId || !contentPath) {
  console.error('Usage: npm run clones:certify -- <operator_id> <content.json>');
  process.exit(2);
}
if (!stdin.isTTY) {
  console.error('Refusing: certification needs an interactive terminal.');
  process.exit(2);
}

const signer = await loadOperatorSigner(ROOT, operatorId);
if (!signer) {
  console.error(`No key for operator ${operatorId}.`);
  process.exit(1);
}
const input = AttestationContentSchema.omit({ seq: true, prev_hash: true }).parse(
  JSON.parse(await readFile(contentPath, 'utf8'))
);

console.log(JSON.stringify({
  agent: input.body.agent_id, score: input.body.final_score, grade: input.body.grade,
  model: input.model, runs: input.runs, expires_at: input.expires_at
}, null, 2));

const rl = createInterface({ input: stdin, output: stdout });
const answer = await rl.question(`Type the agent id (${input.body.agent_id}) to certify: `);
rl.close();
if (answer.trim() !== input.body.agent_id) {
  console.error('Not confirmed. Nothing written.');
  process.exit(1);
}
const a = await certifyGraduation(CHAIN, signer, input, new Date());
console.log(`Certified. seq=${a.seq} record_hash=${a.record_hash}`);
