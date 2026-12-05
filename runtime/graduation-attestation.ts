import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import {
  AuthorizationSchema,
  authorizationMessage,
  canonical,
  verifySignature,
  type OperatorSigner,
  type SignedFields
} from './operator-identity.js';
import { GraduationRecordSchema } from './academy-graduation-types.js';

const sha = z.string().regex(/^[a-f0-9]{64}$/);

export const AttestationContentSchema = z.strictObject({
  seq: z.number().int().min(0),
  prev_hash: z.string().min(1),
  body: GraduationRecordSchema,
  model: z.strictObject({ id: z.string().min(1), sha256: sha }),
  curriculum_sha256: sha,
  eval_suite_sha256: sha,
  evaluator_version: z.string().min(1),
  transcript_sha256: sha,
  runs: z.strictObject({ n: z.number().int().min(1), passed: z.number().int().min(0) }),
  expires_at: z.iso.datetime()
});
export type AttestationContent = z.infer<typeof AttestationContentSchema>;

export const AttestationSchema = AttestationContentSchema.extend({
  record_hash: sha,
  authorization: AuthorizationSchema
});
export type Attestation = z.infer<typeof AttestationSchema>;

export const GENESIS = 'GENESIS';

export function hashContent(content: AttestationContent): string {
  return createHash('sha256').update(canonical(content), 'utf8').digest('hex');
}

export async function readChain(file: string): Promise<Attestation[]> {
  let raw: string;
  try {
    raw = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return raw
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => AttestationSchema.parse(JSON.parse(line)));
}

export async function certifyGraduation(
  file: string,
  signer: OperatorSigner,
  input: Omit<AttestationContent, 'seq' | 'prev_hash'>,
  now: Date
): Promise<Attestation> {
  const chain = await readChain(file);
  const last = chain[chain.length - 1];
  const content = AttestationContentSchema.parse({
    ...input,
    seq: chain.length,
    prev_hash: last ? last.record_hash : GENESIS
  });
  const record_hash = hashContent(content);
  const authorization = signer.sign({
    operation: 'CERTIFY_GRADUATION',
    action_id: content.body.record_id,
    scope_hash: record_hash,
    params: content,
    now
  });
  const attestation = AttestationSchema.parse({ ...content, record_hash, authorization });
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  await appendFile(file, JSON.stringify(attestation) + '\n', { mode: 0o600 });
  return attestation;
}

/**
 * resolveKey must read the operator's public key from the ENROLMENT REGISTRY
 * (and return null if unknown or revoked). Never trust a key stored in the record.
 * Signature freshness (valid_until) is not checked here: it is a short signing window.
 * Long-term validity is expires_at on the attestation itself.
 */
export async function verifyChain(
  file: string,
  resolveKey: (operatorId: string) => string | null | Promise<string | null>
): Promise<{ valid: boolean; errors: string[]; head: string | null; attestations: Attestation[] }> {
  const errors: string[] = [];
  let attestations: Attestation[] = [];
  try {
    attestations = await readChain(file);
  } catch (error) {
    return { valid: false, errors: [`Unreadable chain: ${(error as Error).message}`], head: null, attestations };
  }
  let prev = GENESIS;
  for (const [i, a] of attestations.entries()) {
    const { record_hash, authorization, ...content } = a;
    if (a.seq !== i) errors.push(`#${i}: bad seq ${a.seq}`);
    if (a.prev_hash !== prev) errors.push(`#${i}: prev_hash mismatch`);
    if (hashContent(content) !== record_hash) errors.push(`#${i}: record_hash mismatch (content altered)`);
    if (authorization.operation !== 'CERTIFY_GRADUATION') errors.push(`#${i}: wrong operation`);
    if (authorization.scope_hash !== record_hash) errors.push(`#${i}: signature not bound to record_hash`);
    const key = await resolveKey(authorization.operator_id);
    if (!key) {
      errors.push(`#${i}: operator ${authorization.operator_id} unknown or revoked`);
    } else {
      const { signature, ...fields } = authorization;
      if (!verifySignature(key, authorizationMessage(fields as SignedFields, content), signature)) {
        errors.push(`#${i}: bad signature`);
      }
    }
    prev = record_hash;
  }
  const last = attestations[attestations.length - 1];
  return { valid: errors.length === 0, errors, head: last ? last.record_hash : null, attestations };
}

/** Latest unexpired attestation for the agent that matches what is loaded right now. Call only after verifyChain is valid. */
export function currentCertification(
  attestations: Attestation[],
  agentId: string,
  expected: { model_sha256: string; curriculum_sha256: string; eval_suite_sha256: string },
  now: Date
): Attestation | null {
  const matches = attestations.filter(
    a =>
      a.body.agent_id === agentId &&
      a.model.sha256 === expected.model_sha256 &&
      a.curriculum_sha256 === expected.curriculum_sha256 &&
      a.eval_suite_sha256 === expected.eval_suite_sha256 &&
      Date.parse(a.expires_at) > now.getTime()
  );
  return matches.length ? matches[matches.length - 1]! : null;
}
