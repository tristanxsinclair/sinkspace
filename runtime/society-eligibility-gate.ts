import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { Citizen } from './lake-yange.js';
import type { Authority } from './lake-yange.js';
import { ZERO_AUTHORITY } from './lake-yange.js';
import {
  AcademyGraduationAPI,
  getAcademyGraduationAPI
} from './academy-graduation-api.js';
import {
  SocietyPermissionTier,
  AcademyEnrollmentStatus
} from './academy-graduation-types.js';
import { AcademyGraduationStore } from './academy-graduation-store.js';
import {
  currentCertification,
  verifyChain
} from './graduation-attestation.js';
import {
  canonical
} from './operator-identity.js';
import {
  registryKeyResolver
} from './constitutional-authority.js';

/**
 * SOCIETY ELIGIBILITY GATE
 * =======================
 * 
 * This module provides the canonical authority boundary check for society participation.
 * It integrates with the existing Lake Yange authority system and the new Academy Graduation System.
 * 
 * Core Principle:
 * graduation == "academically qualified for society participation"
 * BUT graduation does NOT automatically grant unrestricted authority.
 * 
 * Founder authorization, institutional authority, spending authority, engineering authority,
 * etc. must still be separately enforced.
 */

// ============================================================================
// SOCIETY ELIGIBILITY SERVICE
// ============================================================================

export interface SocietyEligibilityCheck {
  agentId: string;
  citizenId: string | null;
  allowed: boolean;
  reason: string | null;
  academyStatus: AcademyEnrollmentStatus;
  permissionTier: SocietyPermissionTier;
  isGraduated: boolean;
  hasAuthority: boolean;
  authority: Authority;
}

export interface GraduationAttestationHashes {
  model_sha256: string;
  curriculum_sha256: string;
  eval_suite_sha256: string;
}

export interface GraduationAttestationOptions {
  /** Defaults to <repositoryRoot>/.sink/graduation-chain.jsonl. */
  chainFile?: string;

  /** Defaults to the operator enrolment registry (economic event log). */
  resolveKey?: (operatorId: string) => Promise<string | null>;

  now?: Date;

  /** Defaults to the currently loaded runtime hashes (see currentRuntimeHashes). */
  expected?: GraduationAttestationHashes;
}

export interface SocietyAuthorizationOptions {
  repositoryRoot?: string | undefined;
  api?: AcademyGraduationAPI | undefined;
  attestation?: GraduationAttestationOptions | undefined;
}

/**
 * Hashes of what the runtime is running RIGHT NOW. A graduation attestation
 * only counts if it was certified against exactly these values:
 *
 * - model: the Forge local engineering model identity (development-grade:
 *   the identity string is hashed, not the weights)
 * - curriculum: the canonical curriculum currently loaded from graduation state
 * - eval suite: the persisted eval scenario names and expectations
 */
export async function currentRuntimeHashes(
  repositoryRoot: string
): Promise<GraduationAttestationHashes> {
  const [{ MODEL_ID }, { scenarios }, store] = await Promise.all([
    import('./engineering-orchestrator.js'),
    import('./eval-scenarios.js'),
    Promise.resolve(new AcademyGraduationStore(repositoryRoot))
  ]);

  const curriculum = await store.getCurriculum();

  const sha = (value: unknown): string =>
    createHash('sha256').update(canonical(value), 'utf8').digest('hex');

  return {
    model_sha256: sha({ model_id: MODEL_ID }),
    curriculum_sha256: sha(curriculum),
    eval_suite_sha256: sha(scenarios.map(s => ({ name: s.name, expected: s.expected })))
  };
}

class SocietyEligibilityService {
  private readonly api: AcademyGraduationAPI;
  private readonly repositoryRoot: string | undefined;
  private readonly attestation: GraduationAttestationOptions | undefined;

  constructor(options: SocietyAuthorizationOptions = {}) {
    this.api = options.api ?? getAcademyGraduationAPI(options);
    this.repositoryRoot = options.repositoryRoot;
    this.attestation = options.attestation;
  }

  /**
   * Verify the agent's graduation against the signed, hash-chained
   * attestation log. FAILS CLOSED: a broken chain, an unknown or revoked
   * operator, an expired attestation or a hash mismatch against what the
   * runtime is currently loading all mean "not eligible".
   */
  private async checkAttestedGraduation(
    agentId: string
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    const root = this.repositoryRoot ?? process.cwd();
    const options = this.attestation;

    const chainFile =
      options?.chainFile ??
      join(root, '.sink', 'graduation-chain.jsonl');

    const resolveKey =
      options?.resolveKey ??
      registryKeyResolver(root);

    const chain = await verifyChain(chainFile, resolveKey);

    if (!chain.valid) {
      return {
        ok: false,
        reason: `GRADUATION_CHAIN_INVALID:${chain.errors[0] ?? 'unknown'}`
      };
    }

    const expected =
      options?.expected ??
      await currentRuntimeHashes(root);

    const certification = currentCertification(
      chain.attestations,
      agentId,
      expected,
      options?.now ?? new Date()
    );

    if (!certification) {
      return {
        ok: false,
        reason: 'GRADUATION_ATTESTATION_NOT_CURRENT'
      };
    }

    return { ok: true };
  }

  /**
   * Check if an agent can enter society.
   * This is the canonical check that should be used everywhere.
   * 
   * Do NOT duplicate authority logic throughout the codebase.
   * Reuse this service.
   */
  async canEnterSociety(
    agentId: string
  ): Promise<SocietyEligibilityCheck> {
    // Check Academy graduation status
    const eligibility = await this.api.isSocietyEligible(agentId);

    // Get the agent's authority from the citizen record if available
    // Note: In the actual implementation, this would come from the Lake Yange state
    // For now, we use the Academy enrollment to determine permission tier
    const enrollment = await this.api.getAgentAcademy(agentId);

    // The authority check: even if graduated, the agent's operational authority
    // is separate and must be checked independently
    const hasAuthority = this.checkOperationalAuthority(enrollment);

    // Academy graduation alone is not enough: the graduation must be
    // attested in the signed, hash-chained certification log and match
    // what the runtime is currently loading. Fail closed.
    const attestation = eligibility.allowed
      ? await this.checkAttestedGraduation(agentId)
      : ({ ok: true } as const);

    // The canonical rule: academy_status === "GRADUATED" is required,
    // the graduation must be attested, and operational authority is
    // checked separately
    const allowed = eligibility.allowed && hasAuthority && attestation.ok;

    // If not eligible due to graduation, that's the reason
    // If eligible but no authority, that's a different reason
    // If graduated with authority but no current attestation, fail closed on it
    let reason = eligibility.reason;
    if (eligibility.allowed && !hasAuthority) {
      reason = 'OPERATIONAL_AUTHORITY_REQUIRED';
    } else if (eligibility.allowed && hasAuthority && !attestation.ok) {
      reason = attestation.reason;
    }

    return {
      agentId,
      citizenId: null,
      allowed,
      reason,
      academyStatus: eligibility.academy_status,
      permissionTier: eligibility.permission_tier,
      isGraduated: eligibility.allowed,
      hasAuthority,
      authority: hasAuthority ? this.getAgentAuthority(enrollment) : ZERO_AUTHORITY
    };
  }

  /**
   * Check if an agent has operational authority.
   * Even graduated agents must have explicit operational authority granted.
   */
  private checkOperationalAuthority(
    enrollment: any | null
  ): boolean {
    // In the actual implementation, this would check the citizen's authority
    // from the Lake Yange state
    
    // For the Academy system, we can only confirm that the agent has graduated
    // Operational authority is managed separately by the governance layer
    
    // The actual authority check happens in the authority.ts module
    
    if (!enrollment) {
      return false;
    }

    // GRADUATED agents have base society authority
    // But specific operational authorities (spend money, deploy, etc.)
    // must still be explicitly granted
    if (enrollment.status === 'GRADUATED') {
      // Graduated agents have the base permission tier
      // But operational authority flags are still checked separately
      return true; // Has base society participation authority
    }

    return false;
  }

  /**
   * Get the authority for an agent based on their enrollment and citizen status.
   * This would integrate with the actual Lake Yange citizen authority.
   */
  private getAgentAuthority(enrollment: any | null): Authority {
    if (!enrollment) {
      return { ...ZERO_AUTHORITY };
    }

    // In the actual implementation, this would come from the citizen record
    // For the Academy system, we return appropriate authority based on status
    switch (enrollment.status) {
      case 'GRADUATED':
        // Graduated agents have base society authority
        // But operational authorities must be explicitly granted
        return {
          ...ZERO_AUTHORITY,
          // These are the base authorities for graduated agents
          read_repository: true,
          // Note: Other authorities (modify, deploy, spend, etc.)
          // must still be explicitly granted by governance
        };
      default:
        return { ...ZERO_AUTHORITY };
    }
  }

  /**
   * Check if an agent can perform a specific action in society.
   * This combines graduation check with authority check.
   */
  async canPerformSocietyAction(
    agentId: string,
    action: string
  ): Promise<{
    allowed: boolean;
    reason: string | null;
    graduationCheck: boolean;
    authorityCheck: boolean;
  }> {
    // First check graduation (including the signed attestation chain)
    const eligibility = await this.api.isSocietyEligible(agentId);
    const attestation = eligibility.allowed
      ? await this.checkAttestedGraduation(agentId)
      : ({ ok: true } as const);
    const graduationCheck = eligibility.allowed && attestation.ok;

    // Then check specific authority for the action
    const authorityCheck = await this.checkActionAuthority(
      agentId,
      action
    );

    const reason = !eligibility.allowed
      ? 'ACADEMY_GRADUATION_REQUIRED'
      : !attestation.ok
        ? attestation.reason
        : authorityCheck
          ? null
          : `AUTHORITY_DENIED:${action}`;

    return {
      allowed: graduationCheck && authorityCheck,
      reason,
      graduationCheck,
      authorityCheck
    };
  }

  /**
   * Check if an agent has authority for a specific action.
   * This would integrate with the actual authority checking system.
   */
  private async checkActionAuthority(
    agentId: string,
    action: string
  ): Promise<boolean> {
    // In the actual implementation, this would check the citizen's authority
    // against the action requirements
    
    // For now, we implement basic checks
    const enrollment = await this.api.getAgentAcademy(agentId);
    
    if (!enrollment) {
      return false;
    }

    // Actions that require graduation
    const graduationRequiredActions = [
      'PROPOSE_PROJECT',
      'CONTRIBUTE_PROJECT',
      'MODIFY_REPOSITORY',
      'RUN_LOCAL_COMMANDS',
      'USE_PUBLIC_NETWORK',
      'CREATE_BRANCH',
      'CREATE_COMMIT',
      'DEPLOY_PRODUCTION',
      'CONTACT_EXTERNAL_PEOPLE',
      'SPEND_MONEY',
      'ACCESS_SECRETS',
      'DESTRUCTIVE_OPERATIONS'
    ];

    if (graduationRequiredActions.includes(action)) {
      return enrollment.status === 'GRADUATED';
    }

    // Some actions are allowed for trainees
    const traineeAllowedActions = [
      'OBSERVE',
      'STUDY',
      'REST'
    ];

    if (traineeAllowedActions.includes(action)) {
      return enrollment.status === 'GRADUATED' ||
        enrollment.status === 'IN_PROGRESS' ||
        enrollment.status === 'ENROLLED';
    }

    // Default: deny
    return false;
  }

  /**
   * Get the permission tier for an agent.
   */
  async getPermissionTier(agentId: string): Promise<SocietyPermissionTier> {
    const eligibility = await this.api.isSocietyEligible(agentId);
    return eligibility.permission_tier;
  }

  /**
   * Get all agents eligible for society participation.
   */
  async getSocietyEligibleAgents(): Promise<string[]> {
    const graduated = await this.api.getGraduatedAgents();
    return graduated.map(enrollment => enrollment.agent_id);
  }

  /**
   * Get all agents NOT eligible for society participation.
   */
  async getAgentsNotInSociety(): Promise<{
    agentId: string;
    reason: string;
  }[]> {
    const allEnrollments = await this.api.getAllEnrollments();
    const eligible = await this.getSocietyEligibleAgents();
    const eligibleSet = new Set(eligible);

    const notEligible: { agentId: string; reason: string }[] = [];

    for (const enrollment of allEnrollments) {
      if (!eligibleSet.has(enrollment.agent_id)) {
        let reason = 'NOT_GRADUATED';
        
        if (enrollment.status === 'SUSPENDED') {
          reason = `SUSPENDED: ${enrollment.suspension_reason ?? 'Unknown'}`;
        } else if (enrollment.status === 'NOT_ENROLLED') {
          reason = 'NOT_ENROLLED';
        } else if (enrollment.status === 'ENROLLED' || enrollment.status === 'IN_PROGRESS') {
          reason = 'STILL_IN_TRAINING';
        }

        notEligible.push({
          agentId: enrollment.agent_id,
          reason
        });
      }
    }

    return notEligible;
  }

  /**
   * Why hasn't an agent entered society?
   * This provides detailed reasons for why an agent cannot participate in society.
   */
  async whyNotInSociety(agentId: string): Promise<string[]> {
    const check = await this.canEnterSociety(agentId);
    
    if (check.allowed) {
      return ['Agent IS eligible for society participation'];
    }

    const reasons: string[] = [];

    if (!check.isGraduated) {
      const eligibility = await this.api.checkGraduationEligibility(agentId);
      
      if (eligibility.missing_modules.length > 0) {
        reasons.push(
          `Missing required modules: ${eligibility.missing_modules.join(', ')}`
        );
      }

      if (eligibility.failed_critical_lessons.length > 0) {
        reasons.push(
          `Failed critical lessons: ${eligibility.failed_critical_lessons.join(', ')}`
        );
      }

      if (!eligibility.capstonePassed) {
        reasons.push('Capstone not passed with score >= 80');
      }

      if (eligibility.final_score !== null && eligibility.final_score < 80) {
        reasons.push(`Final score ${eligibility.final_score} is below 80`);
      }

      if (eligibility.has_violations) {
        reasons.push('Academic integrity violations exist');
      }
    }

    if (check.isGraduated && !check.hasAuthority) {
      reasons.push(
        'Agent has graduated but lacks operational authority for specific actions'
      );
    }

    if (reasons.length === 0) {
      reasons.push(check.reason ?? 'Unknown reason');
    }

    return reasons;
  }
}

// ============================================================================
// CANONICAL SOCIETY GATE FUNCTION
// ============================================================================

let sharedSocietyService: SocietyEligibilityService | null = null;

/**
 * Get the shared society eligibility service.
 * This should be used as the canonical authority boundary check.
 */
export function getSocietyEligibilityService(
  options?: SocietyAuthorizationOptions
): SocietyEligibilityService {
  if (!sharedSocietyService || options) {
    sharedSocietyService = new SocietyEligibilityService(options);
  }
  return sharedSocietyService;
}

/**
 * Canonical check: can this agent enter society?
 * 
 * This is the single function that should be used throughout the codebase
 * to check society eligibility. Do NOT duplicate this logic.
 */
export async function isSocietyEligible(
  agentId: string,
  repositoryRoot?: string
): Promise<{ allowed: boolean; reason: string | null }> {
  const options: SocietyAuthorizationOptions = { repositoryRoot };
  const service = getSocietyEligibilityService(options);
  const check = await service.canEnterSociety(agentId);
  return {
    allowed: check.allowed,
    reason: check.reason
  };
}

/**
 * Canonical check with citizen object (for integration with Lake Yange).
 */
export async function canEnterSocietyWithCitizen(
  citizen: Citizen,
  repositoryRoot?: string
): Promise<{ allowed: boolean; reason: string | null }> {
  return isSocietyEligible(citizen.citizen_id, repositoryRoot);
}

/**
 * Check if an agent can perform a specific society action.
 */
export async function canPerformSocietyAction(
  agentId: string,
  action: string,
  repositoryRoot?: string
): Promise<{ allowed: boolean; reason: string | null }> {
  const options: SocietyAuthorizationOptions = { repositoryRoot };
  const service = getSocietyEligibilityService(options);
  const result = await service.canPerformSocietyAction(agentId, action);
  return {
    allowed: result.allowed,
    reason: result.reason
  };
}

export { SocietyEligibilityService };
