import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  publicResearch,
  setPublicResearchLookup,
  validatingLookup
} from '../runtime/public-research.js';

type LookupResult = {
  error: Error | null;
  address: string | Array<{ address: string; family: number }>;
  family?: number | undefined;
};

function lookupOnce(
  hostname: string,
  options: { all?: boolean }
): Promise<LookupResult> {
  return new Promise(resolve => {
    validatingLookup()(
      hostname,
      options,
      (error, address, family) => {
        resolve({ error, address, family });
      }
    );
  });
}

test(
  'validating lookup with {all: true} delivers the array shape with exactly one validated record',
  async () => {
    setPublicResearchLookup(
      (_hostname, _options, callback) => {
        callback(null, '93.184.216.34', 4);
      }
    );

    try {
      const result =
        await lookupOnce('example.com', {
          all: true
        });

      assert.equal(result.error, null);

      assert.deepEqual(
        result.address,
        [
          {
            address: '93.184.216.34',
            family: 4
          }
        ]
      );
    } finally {
      setPublicResearchLookup(null);
    }
  }
);

test(
  'validating lookup without options delivers the single-address form (null, address, family)',
  async () => {
    setPublicResearchLookup(
      (_hostname, _options, callback) => {
        callback(null, '93.184.216.34', 4);
      }
    );

    try {
      const result =
        await lookupOnce('example.com', {});

      assert.equal(result.error, null);

      assert.equal(
        result.address,
        '93.184.216.34'
      );

      assert.equal(result.family, 4);
    } finally {
      setPublicResearchLookup(null);
    }
  }
);

test(
  'validating lookup refuses private addresses in the array shape',
  async () => {
    for (const address of [
      '127.0.0.1',
      '10.0.0.5',
      '::1',
      '192.168.1.1'
    ]) {
      setPublicResearchLookup(
        (_hostname, _options, callback) => {
          callback(null, address, 4);
        }
      );

      try {
        const result =
          await lookupOnce('example.com', {
            all: true
          });

        assert.ok(
          result.error,
          `expected refusal for ${address}`
        );

        assert.match(
          result.error!.message,
          /PUBLIC_RESEARCH_PRIVATE_ADDRESS/
        );
      } finally {
        setPublicResearchLookup(null);
      }
    }
  }
);

test(
  'validating lookup refuses private addresses in the single-address shape',
  async () => {
    for (const address of [
      '127.0.0.1',
      '10.0.0.5',
      '::1',
      '192.168.1.1'
    ]) {
      setPublicResearchLookup(
        (_hostname, _options, callback) => {
          callback(null, address, 4);
        }
      );

      try {
        const result =
          await lookupOnce('example.com', {});

        assert.ok(
          result.error,
          `expected refusal for ${address}`
        );

        assert.match(
          result.error!.message,
          /PUBLIC_RESEARCH_PRIVATE_ADDRESS/
        );
      } finally {
        setPublicResearchLookup(null);
      }
    }
  }
);

test(
  'the real connector path refuses a loopback destination end to end',
  async () => {
    /*
     * No injected resolver: the real system lookup is active. A local
     * server on 127.0.0.1 is the destination, and the request must be
     * refused before anything is fetched.
     */
    setPublicResearchLookup(null);

    const validating =
      await lookupOnce('localhost', {
        all: true
      });

    assert.ok(validating.error);

    assert.match(
      validating.error!.message,
      /PUBLIC_RESEARCH_PRIVATE_ADDRESS/
    );

    const server = createServer(
      (_request, response) => {
        response.end('must not be reached');
      }
    );

    await new Promise<void>(resolve =>
      server.listen(0, '127.0.0.1', resolve)
    );

    const { port } =
      server.address() as AddressInfo;

    try {
      await assert.rejects(
        () =>
          publicResearch({
            mode: 'fetch',
            url: `https://127.0.0.1:${port}/`
          }),
        (error: unknown) =>
          error instanceof Error &&
          /PUBLIC_RESEARCH_PRIVATE_HOST|PUBLIC_RESEARCH_NONSTANDARD_PORT/.test(
            error.message
          )
      );
    } finally {
      await new Promise<void>(resolve =>
        server.close(() => resolve())
      );
    }
  }
);
