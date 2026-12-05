import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import path from 'node:path';
import { loadOperatorSigner } from './operator-identity.js';
import { ConstitutionalPlanStore } from './constitutional-plan-store.js';
import {
  authorizeConstitutionalPlan,
  constitutionalAuthorizationReply,
  planAuthorizationParams
} from './constitutional-authority.js';

const ROOT = path.resolve(import.meta.dirname, '..');

const [operatorId, planId] = process.argv.slice(2);
if (!operatorId || !planId) {
  console.error('Usage: npm run clones:authorize -- <operator_id> <plan_id>');
  process.exit(2);
}
if (!stdin.isTTY) {
  console.error('Refusing: plan authorization needs an interactive terminal.');
  process.exit(2);
}

const planStore = new ConstitutionalPlanStore(
  path.join(ROOT, '.sink/lake-yange/pending-plans')
);

const plan = await planStore.load(planId);

if (plan.status !== 'PENDING') {
  console.error(`Plan ${plan.plan_id} is ${plan.status}, not PENDING. Nothing to authorize.`);
  process.exit(1);
}

console.log(JSON.stringify({
  plan_id: plan.plan_id,
  proposal_id: plan.proposal_id,
  proposal_digest: plan.proposal_digest,
  target_system: plan.target_system,
  objective: plan.objective,
  engineering_spec: plan.engineering_spec
    ? { target_path: plan.engineering_spec.target_path, operation: plan.engineering_spec.operation }
    : null
}, null, 2));

const rl = createInterface({ input: stdin, output: stdout });
const answer = await rl.question(`Type the plan id (${plan.plan_id}) to sign this authorization: `);
rl.close();
if (answer.trim() !== plan.plan_id) {
  console.error('Not confirmed. Nothing signed or written.');
  process.exit(1);
}

const signer = await loadOperatorSigner(ROOT, operatorId);
if (!signer) {
  console.error(`No key for operator ${operatorId}. Enroll the operator first.`);
  process.exit(1);
}

const authorization = signer.sign({
  operation: 'AUTHORIZE_PLAN',
  action_id: plan.plan_id,
  scope_hash: plan.proposal_digest,
  params: planAuthorizationParams(plan),
  now: new Date()
});

const result = await authorizeConstitutionalPlan(ROOT, plan.plan_id, authorization);
console.log(constitutionalAuthorizationReply(result));
