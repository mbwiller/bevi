import assert from 'node:assert/strict';
import test from 'node:test';
import { isTasteFeedback, isTasteReason, TASTE_REASONS } from '../src/taste.ts';

const ranking = { kind: 'ranking', rankingId: 'rank', bevId: 'bev', reason: null, orderAgain: null };
const hidden = { kind: 'hidden', bevId: 'bev', reason: null };

test('reasons, both repeat answers and explicit clears are distinct', () => {
  for (const reason of [...TASTE_REASONS, null]) {
    assert.equal(isTasteFeedback({ ...ranking, reason }), true);
    assert.equal(isTasteFeedback({ ...hidden, reason }), true);
  }
  for (const orderAgain of [true, false]) assert.equal(isTasteFeedback({ ...ranking, orderAgain }), true);
});

test('reject unknown, incomplete or conflicting feedback before sending', () => {
  for (const input of [
    null, [], {}, { ...ranking, kind: 'other' }, { ...ranking, rankingId: ' ' },
    { ...hidden, bevId: '' }, { ...hidden, reason: undefined }, { ...hidden, reason: 'arbitrary text' },
    { ...hidden, rankingId: 'rank' }, { ...hidden, orderAgain: false }, { ...ranking, orderAgain: 0 },
    { ...ranking, orderAgain: true, reason: 'preparation' }, { ...ranking, note: 'private' },
  ]) assert.equal(isTasteFeedback(input), false);
  assert.equal(isTasteReason('TOO_SWEET'), false);
});
