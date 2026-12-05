import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreToGrade, gradeToNumeric } from '../runtime/academy-graduation-types.js';

test('grade never decreases as score rises', () => {
  let prev = -1;
  for (let s = 0; s <= 100; s += 0.5) {
    const g = gradeToNumeric(scoreToGrade(s));
    assert.ok(g >= prev, `grade dropped at score ${s}`);
    prev = g;
  }
});
