import test from 'node:test';
import assert from 'node:assert/strict';

import { parseDuckDuckGoHtml } from '../runtime/public-research.js';

const FIXTURE = `
<div class="result">
  <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fduckduckgo.com%2Fy.js%3Fad_domain%3Dsponsored.example%26ad_provider%3Dadco%26ad_type%3Dtextad">Sponsored result</a>
  <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Ffirst">First real result</a>
  <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.net%2Fsecond">Second real result</a>
</div>`;

test(
  'parseDuckDuckGoHtml drops the ad result and keeps the real ones in order',
  () => {
    const results =
      parseDuckDuckGoHtml(FIXTURE);

    assert.deepEqual(
      results.map(
        result => result.url
      ),
      [
        'https://example.org/first',
        'https://example.net/second'
      ]
    );

    assert.equal(
      results.length,
      2
    );
  }
);

test(
  'parseDuckDuckGoHtml drops results carrying ad parameters on any host',
  () => {
    const fixture = `
      <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Ftracker.example%2Fclick%3Fad_domain%3Dsponsored.example">Ad via parameter</a>
      <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Freal">Real result</a>
    `;

    const results =
      parseDuckDuckGoHtml(fixture);

    assert.deepEqual(
      results.map(
        result => result.url
      ),
      ['https://example.com/real']
    );
  }
);
