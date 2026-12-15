import assert from 'node:assert/strict';
import test from 'node:test';
import { computeFeeSplit, PLATFORM_COMMISSION_PERCENT } from '../src/utils/fees.js';

test('commission is 4% of the booking amount and comes out of the host share', () => {
  const split = computeFeeSplit(100000);

  assert.equal(PLATFORM_COMMISSION_PERCENT, 4);
  assert.equal(split.commissionPercent, 4);
  assert.equal(split.platformFeePaise, 4000);
  assert.equal(split.hostNetAmountPaise, 96000);
  // The customer is charged the booking amount only.
  assert.equal(split.platformFeePaise + split.hostNetAmountPaise, 100000);
});

test('decimal amounts round consistently and never overcharge the host', () => {
  const split = computeFeeSplit(12345);
  assert.equal(split.platformFeePaise, Math.round(12345 * 0.04));
  assert.equal(split.hostNetAmountPaise, 12345 - split.platformFeePaise);

  const tiny = computeFeeSplit(1);
  assert.equal(tiny.platformFeePaise, 0);
  assert.equal(tiny.hostNetAmountPaise, 1);
});

test('invalid amounts produce a zero split instead of NaN', () => {
  const split = computeFeeSplit('not-a-number');
  assert.equal(split.platformFeePaise, 0);
  assert.equal(split.hostNetAmountPaise, 0);
});
