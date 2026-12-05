import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import path from 'node:path';
import { FounderAuthorizationStore } from './founder-authorization-store.js';
import {
  executeConstitutionalEngineering,
  constitutionalEngineeringReply
} from './constitutional-engineering.js';

const ROOT = path.resolve(import.meta.dirname, '..');

const [authorizationId] = process.argv.slice(2);
if (!authorizationId) {
  console.error('Usage: npm run clones:execute -- <authorization_id>');
  process.exit(2);
}
if (!stdin.isTTY) {
  console.error('Refusing: consuming an authorization needs an interactive terminal.');
  process.exit(2);
}

const authorizationStore = new FounderAuthorizationStore(
  path.join(ROOT, '.sink/lake-yange/authorizations')
);

const authorization = await authorizationStore.load(authorizationId);

console.log(JSON.stringify({
  authorization_id: authorization.authorization_id,
  plan_id: authorization.plan_id,
  proposal_id: authorization.proposal_id,
  proposal_digest: authorization.proposal_digest,
  target_system: authorization.target_system,
  objective: authorization.objective,
  execution_limit: authorization.execution_limit,
  executions_consumed: authorization.executions_consumed,
  consumed: authorization.consumed
}, null, 2));

const rl = createInterface({ input: stdin, output: stdout });
const answer = await rl.question(`Type the authorization id (${authorization.authorization_id}) to execute it: `);
rl.close();
if (answer.trim() !== authorization.authorization_id) {
  console.error('Not confirmed. Nothing executed.');
  process.exit(1);
}

const result = await executeConstitutionalEngineering(ROOT, authorization.authorization_id);
console.log(constitutionalEngineeringReply(result));
