import test from 'node:test';
import assert from 'node:assert/strict';

import {
  publicResearch,
  setPublicResearchLookup
} from '../runtime/public-research.js';

test(
  'public research refuses the request when connection-time DNS resolves to a private address',
  async () => {
    let calls = 0;

    setPublicResearchLookup(
      (_hostname, _options, callback) => {
        calls += 1;

        if (calls === 1) {
          callback(null, '93.184.216.34', 4);
          return;
        }

        callback(null, '127.0.0.1', 4);
      }
    );

    try {
      await assert.rejects(
        () =>
          publicResearch({
            mode: 'fetch',
            url: 'https://example.com/'
          }),
        (error: unknown) => {
          const cause =
            (
              error as
                { cause?: { message?: string } }
            )?.cause?.message ?? '';

          const text =
            `${error instanceof Error ? error.message : ''} ${cause}`;

          assert.ok(
            text.includes(
              'PUBLIC_RESEARCH_PRIVATE_ADDRESS'
            ),
            `expected a private-address refusal, got: ${text}`
          );

          assert.ok(
            calls >= 2,
            'expected the connector to re-resolve at connection time'
          );

          return true;
        }
      );
    } finally {
      setPublicResearchLookup(null);
    }
  }
);
