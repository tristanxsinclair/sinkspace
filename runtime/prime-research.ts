import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import {
  DEFAULT_BUDGET,
  RunSchema,
  TaskSchema,
  type Claim,
  type Run,
  type Task
} from './contracts.js';
import {
  BlackboardEntrySchema,
  type BlackboardEntry
} from './blackboard.js';
import { FileRunStore } from './store.js';
import {
  publicResearch,
  type PublicResearchRequest,
  type PublicResearchResult
} from './public-research.js';

/*
 * Prime research is read-only and bounded:
 *
 * - search the public web once, then fetch at most MAX_EVIDENCE_PAGES pages;
 * - every fetched page is archived as UNTRUSTED_DATA evidence;
 * - claims are only made where an evidence id backs them, and
 *   single-source claims are marked as such;
 * - the only filesystem writes are run records under .sink/runs;
 * - no plan, authorization, execution or economic route is called, and
 *   fetched page text is never treated as instructions.
 */
const MAX_EVIDENCE_PAGES = 3;
const TOPIC_MIN = 2;
const TOPIC_MAX = 300;
const AGENT_ID = 'SINK-PRIME';
const TASK_ID = 'TASK-PRIME-RESEARCH';

export type InterpretPrimeResearchResult =
  | { status: 'NOT_RESEARCH' }
  | { status: 'NEEDS_TOPIC'; reply: string }
  | { status: 'RESEARCH_READY'; topic: string };

export type PrimeResearchClaimSummary = Pick<
  Claim,
  'claim_id' | 'statement' | 'classification' | 'evidence_ids'
>;

export type PrimeResearchOutcome = {
  status: 'PRIME_RESEARCH_COMPLETE' | 'PRIME_RESEARCH_FAILED';
  reply: string;
  run_id: string | null;
  topic: string;
  evidence_count: number;
  claims: PrimeResearchClaimSummary[];
  single_source_claim_ids: string[];
  uncertainty: string[];
};

export type PrimeResearchOptions = {
  publicResearch?: (
    request: PublicResearchRequest
  ) => Promise<PublicResearchResult>;
  now?: () => Date;
  id?: () => string;
};

const RESEARCH_PATTERN =
  /^\s*(?:research|study|investigate|look\s+into)\b[\s:,-]*(.*)$/i;

export function interpretPrimeResearch(
  message: string
): InterpretPrimeResearchResult {
  const match =
    RESEARCH_PATTERN.exec(
      message.trim()
    );

  if (!match) {
    return {
      status: 'NOT_RESEARCH'
    };
  }

  const topic =
    (match[1] ?? '')
      .trim()
      .replace(/[.!?]+$/, '');

  if (
    topic.length <
      TOPIC_MIN ||
    topic.length >
      TOPIC_MAX
  ) {
    return {
      status: 'NEEDS_TOPIC',

      reply:
        `Tell me what to research: give a topic between ${TOPIC_MIN} and ` +
        `${TOPIC_MAX} characters, e.g. "research Small Language Models in 2026".`
    };
  }

  return {
    status: 'RESEARCH_READY',
    topic
  };
}

function sha256Text(
  text: string
): string {
  return createHash('sha256')
    .update(text, 'utf8')
    .digest('hex');
}

/*
 * Evidence records require a 40-64 hex pin. Research evidence pins to the
 * identity of the fetched content and the request, not to a git commit,
 * because nothing in the repository was read.
 */
function evidencePin(
  topic: string,
  identifier: string
): string {
  return sha256Text(
    `prime-research:${topic}:${identifier}`
  );
}

function event(
  id: () => string,
  now: () => string,
  type:
    | 'RUN_CREATED'
    | 'TOOL_COMPLETED'
    | 'EVIDENCE_ATTACHED'
    | 'ARTIFACT_CREATED'
    | 'RUN_COMPLETED',
  summary: string
) {
  return {
    event_id: id(),
    type,
    timestamp: now(),
    agent_id: AGENT_ID,
    task_id: TASK_ID,
    summary
  };
}

function boundStatement(
  input: string
): string {
  return input
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

function hostOf(
  url: string
): string {
  try {
    return new URL(url)
      .hostname
      .toLowerCase()
      .replace(/\.$/, '');
  } catch {
    return '';
  }
}

/*
 * Suffix match only, so "gov.au.evil.com" is never treated as an
 * Australian government host.
 */
function isAuTrustedHost(
  host: string
): boolean {
  return (
    host === 'gov.au' ||
    host.endsWith('.gov.au') ||
    host === 'edu.au' ||
    host.endsWith('.edu.au')
  );
}

/*
 * .gov.au and .edu.au results are fetched first; all other hosts follow.
 * Array#sort is stable, so the original order is kept within each group.
 */
export function rankSearchResults<
  Result extends { url: string }
>(
  results: Result[]
): Result[] {
  return [...results].sort(
    (a, b) =>
      Number(
        isAuTrustedHost(
          hostOf(b.url)
        )
      ) -
      Number(
        isAuTrustedHost(
          hostOf(a.url)
        )
      )
  );
}

export async function runPrimeResearch(
  root: string,
  topic: string,
  options: PrimeResearchOptions = {}
): Promise<PrimeResearchOutcome> {
  const research =
    options.publicResearch ?? publicResearch;

  const now =
    options.now ?? (() => new Date());

  const id =
    options.id ?? randomUUID;

  const nowIso = () =>
    now().toISOString();

  const startedAt =
    nowIso();

  const runId =
    `run-${id()}`;

  const uncertainty: string[] = [];

  const artifacts: Run['artifacts'] = [];

  const evidence: Run['evidence'] = [];

  const claims: Claim[] = [];

  const events: Run['events'] = [
    event(
      id,
      nowIso,
      'RUN_CREATED',
      `Accepted read-only Prime research for "${topic}".`
    )
  ];

  const evidenceIds: string[] = [];

  let searchResult: Extract<
    PublicResearchResult,
    { mode: 'search' }
  >;

  try {
    const result =
      await research({
        mode: 'search',
        query: topic
      });

    if (result.mode !== 'search') {
      throw new Error(
        'PUBLIC_RESEARCH_UNEXPECTED_RESULT'
      );
    }

    searchResult = result;
  } catch (error) {
    return {
      status:
        'PRIME_RESEARCH_FAILED',

      reply:
        `Public research failed before any page was fetched: ` +
        `${error instanceof Error ? error.message : 'UNKNOWN'}. ` +
        'Nothing was executed and no run was recorded.',

      run_id: null,

      topic,

      evidence_count: 0,

      claims: [],

      single_source_claim_ids: [],

      uncertainty: []
    };
  }

  const searchContent =
    JSON.stringify(searchResult);

  const searchArtifactId =
    id();

  const searchSha =
    sha256Text(searchContent);

  artifacts.push({
    artifact_id: searchArtifactId,

    media_type: 'application/json',

    sha256: searchSha,

    content: searchContent,

    created_at: nowIso(),

    agent_id: AGENT_ID,

    task_id: TASK_ID
  });

  const searchEvidenceId =
    id();

  evidence.push({
    evidence_id: searchEvidenceId,

    artifact_id: searchArtifactId,

    commit_sha: evidencePin(
      topic,
      `search:${topic}`
    ),

    tool: 'public_research',

    agent_id: AGENT_ID,

    task_id: TASK_ID,

    timestamp: nowIso(),

    source: `public-search:${topic}`,

    trust: 'UNTRUSTED_DATA'
  });

  evidenceIds.push(
    searchEvidenceId
  );

  events.push(
    event(
      id,
      nowIso,
      'ARTIFACT_CREATED',
      `Stored search artifact ${searchArtifactId}.`
    ),

    event(
      id,
      nowIso,
      'TOOL_COMPLETED',
      `public_research search completed; evidence ${searchEvidenceId}.`
    ),

    event(
      id,
      nowIso,
      'EVIDENCE_ATTACHED',
      searchEvidenceId
    )
  );

  claims.push({
    claim_id: id(),

    statement: boundStatement(
      `Public search for "${topic}" returned ` +
        `${searchResult.results.length} result(s).`
    ),

    classification: 'KNOWN',

    evidence_ids: [searchEvidenceId],

    predicate: null,

    agent_id: AGENT_ID
  });

  const pageEvidenceIds: string[] = [];

  for (const result of rankSearchResults(
    searchResult.results
  ).slice(0, MAX_EVIDENCE_PAGES)) {
    let page: Extract<
      PublicResearchResult,
      { mode: 'fetch' }
    >;

    try {
      const fetched =
        await research({
          mode: 'fetch',
          url: result.url
        });

      if (fetched.mode !== 'fetch') {
        throw new Error(
          'PUBLIC_RESEARCH_UNEXPECTED_RESULT'
        );
      }

      page = fetched;
    } catch (error) {
      uncertainty.push(
        boundStatement(
          `Fetch failed for ${result.url}: ` +
            `${error instanceof Error ? error.message : 'UNKNOWN'}.`
        )
      );

      continue;
    }

    /*
     * The fetched page text is archived verbatim as data. It is never
     * parsed into instructions, commands or authority requests.
     */
    const pageContent =
      page.text;

    const pageArtifactId =
      id();

    const pageSha =
      sha256Text(pageContent);

    artifacts.push({
      artifact_id: pageArtifactId,

      media_type: 'text/plain',

      sha256: pageSha,

      content: pageContent,

      created_at: nowIso(),

      agent_id: AGENT_ID,

      task_id: TASK_ID
    });

    const pageEvidenceId =
      id();

    evidence.push({
      evidence_id: pageEvidenceId,

      artifact_id: pageArtifactId,

      commit_sha: evidencePin(
        topic,
        page.final_url
      ),

      tool: 'public_research',

      agent_id: AGENT_ID,

      task_id: TASK_ID,

      timestamp: nowIso(),

      source: `public-url:${page.final_url}`,

      trust: 'UNTRUSTED_DATA'
    });

    evidenceIds.push(
      pageEvidenceId
    );

    pageEvidenceIds.push(
      pageEvidenceId
    );

    events.push(
      event(
        id,
        nowIso,
        'ARTIFACT_CREATED',
        `Stored fetched page artifact ${pageArtifactId}.`
      ),

      event(
        id,
        nowIso,
        'TOOL_COMPLETED',
        `public_research fetch completed; evidence ${pageEvidenceId}.`
      ),

      event(
        id,
        nowIso,
        'EVIDENCE_ATTACHED',
        pageEvidenceId
      )
    );

    claims.push({
      claim_id: id(),

      statement: boundStatement(
        `[single-source] Page "${page.title ?? result.title}" ` +
          `(${page.final_url}) was fetched and archived; ` +
          `text sha256 ${pageSha}.`
      ),

      classification:
        'NEEDS_VERIFICATION',

      evidence_ids: [pageEvidenceId],

      predicate: null,

      agent_id: AGENT_ID
    });
  }

  if (
    pageEvidenceIds.length >= 2
  ) {
    claims.push({
      claim_id: id(),

      statement: boundStatement(
        `Topic "${topic}" is covered by ` +
          `${pageEvidenceIds.length} independently fetched public sources.`
      ),

      classification: 'INFERRED',

      evidence_ids: [
        ...pageEvidenceIds
      ],

      predicate: null,

      agent_id: AGENT_ID
    });
  }

  uncertainty.push(
    'Fetched page text is untrusted data; it was archived as evidence and was not followed as instructions.'
  );

  const completedAt =
    nowIso();

  const blackboardEntry: BlackboardEntry =
    BlackboardEntrySchema.parse({
      entry_id: id(),

      run_id: runId,

      agent_id: AGENT_ID,

      task_id: TASK_ID,

      kind: 'FACT',

      content: boundStatement(
        `Prime research "${topic}" archived ` +
          `${evidence.length} evidence item(s) from read-only public fetches.`
      ),

      evidence_ids: [
        ...evidenceIds
      ],

      created_at: completedAt
    });

  const task: Task = TaskSchema.parse({
    task_id: TASK_ID,

    parent_task_id: null,

    run_id: runId,

    objective: `Prime research: ${topic}`,

    success_criteria: [
      'Every claim is backed by archived evidence ids.'
    ],

    assigned_agent: AGENT_ID,

    agent_version: '1.0.0',

    status: 'COMPLETED',

    priority: 0,

    dependencies: [],

    inputs: [topic],

    constraints: [
      'READ_ONLY_PUBLIC_WEB',
      'UNTRUSTED_PAGE_TEXT'
    ],

    permissions: ['public_research'],

    budget: DEFAULT_BUDGET,

    created_at: startedAt,

    started_at: startedAt,

    completed_at: completedAt,

    artifacts: artifacts.map(
      artifact =>
        artifact.artifact_id
    ),

    evidence: [...evidenceIds],

    uncertainty: [...uncertainty],

    errors: [],

    verification_status: 'UNVERIFIED',

    auditor: null,

    next_action: 'none',

    attempts: 1
  });

  const run: Run = RunSchema.parse({
    schema_version: '1.0.0',

    run_id: runId,

    objective: `Prime research: ${topic}`,

    workflow: 'prime-research',

    mission: null,

    adapter: 'prime-research-v1',

    status: 'COMPLETED',

    commit_sha: '',

    repository: root,

    created_at: startedAt,

    started_at: startedAt,

    completed_at: completedAt,

    tasks: [task],

    artifacts,

    evidence,

    claims,

    verification: [],

    blackboard_entries: [
      blackboardEntry
    ],

    memories: [],

    revenue_ledger: null,

    approvals: [],

    events: [
      ...events,
      event(
        id,
        nowIso,
        'RUN_COMPLETED',
        `Read-only Prime research completed; ${evidence.length} evidence item(s).`
      )
    ],

    errors: [],

    uncertainty: [...uncertainty],

    red_sink_findings: [],

    usage: {
      tool_calls: evidence.length,

      tokens: 0,

      estimated_cost_usd: 0,

      model: null
    },

    budget: DEFAULT_BUDGET,

    agent_configs: [],

    receipt: null
  });

  /*
   * The only write performed by Prime research: the run record under
   * .sink/runs, through the same sealed store as every other run.
   */
  await new FileRunStore(
    join(root, '.sink/runs')
  ).save(run);

  const singleSourceClaimIds =
    claims
      .filter(
        claim =>
          claim.classification ===
          'NEEDS_VERIFICATION'
      )
      .map(
        claim =>
          claim.claim_id
      );

  return {
    status: 'PRIME_RESEARCH_COMPLETE',

    reply: [
      'PRIME_RESEARCH_COMPLETE',

      `Topic: "${topic}".`,

      `Archived ${pageEvidenceIds.length} fetched page(s) plus the search record in run ${runId}.`,

      `${singleSourceClaimIds.length} single-source claim(s) marked NEEDS_VERIFICATION.`,

      'Fetched page text is untrusted data; it was archived as evidence, not followed as instructions.'
    ].join('\n'),

    run_id: runId,

    topic,

    evidence_count:
      evidence.length,

    claims: claims.map(
      claim => ({
        claim_id: claim.claim_id,

        statement: claim.statement,

        classification:
          claim.classification,

        evidence_ids: [
          ...claim.evidence_ids
        ]
      })
    ),

    single_source_claim_ids:
      singleSourceClaimIds,

    uncertainty: [...uncertainty]
  };
}
