import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dispatch, offerRequest } from '@uzbite/shared/delivery';

test('UB-D1 fixtures, privacy and exclusive audience', () => {
  const fixtures = JSON.parse(readFileSync(new URL('../../docs/courier-v4/UB-D1.json', import.meta.url), 'utf8'));
  for (const value of Object.values(fixtures)) dispatch.parse(value);
  assert(!dispatch.safeParse({ ...fixtures.pickup, code: '0000' }).success);
  assert(!offerRequest.safeParse({ audience: 'PUBLIC', courierId: 'a', expectedVersion: 0 }).success);
  assert(!offerRequest.safeParse({ audience: 'DIRECT', expectedVersion: 0 }).success);
});
