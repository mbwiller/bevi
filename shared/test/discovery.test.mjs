import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalRetailCode, isCatalogSuggestion } from '../src/discovery.ts';
import { ANALYTICS_DEFINITIONS } from '../src/analytics.ts';

test('new barcode suggestions require a valid retail check digit and preserve meaningful zeros', () => {
  assert.equal(canonicalRetailCode('0036000291452'), '036000291452');
  assert.equal(canonicalRetailCode('036000291452'), '036000291452');
  assert.equal(canonicalRetailCode('4006381333931'), '4006381333931');
  assert.equal(canonicalRetailCode('96385074'), '96385074');
  for (const value of ['036000291453', '00000000', '96385074 ', '9638507', '9638507x', null, 96385074])
    assert.equal(canonicalRetailCode(value), null);
});

test('corrections accept only the evidence needed for the selected report', () => {
  for (const valid of [
    { kind: 'wrong_link', venueId: 'shop' }, { kind: 'closed', venueId: 'shop' },
    { kind: 'barcode', bevId: 'drink', barcode: '96385074' },
    { kind: 'not_listed', venueId: 'shop', bevId: 'drink' },
    { kind: 'on_menu', venueId: 'shop', bevId: 'drink' },
  ]) {
    assert.ok(isCatalogSuggestion(valid));
    assert.equal(isCatalogSuggestion({ ...valid, coordinates: 'private' }), false);
  }
  for (const invalid of [null, [], {kind:'on_menu', venueId:'shop'}, {kind:'closed', venueId:' '},
    {kind:'barcode', bevId:'drink', barcode:'96385071'}, {kind:'other', venueId:'shop'}])
    assert.equal(isCatalogSuggestion(invalid), false);
});

test('voluntary use remains separate from signup milestones and all definitions are unique', () => {
  const metrics = new Map(ANALYTICS_DEFINITIONS.map(d => [d.id, d]));
  assert.equal(metrics.size, ANALYTICS_DEFINITIONS.length);
  assert.equal(metrics.get('activation_third').source, 'milestones');
  assert.equal(metrics.get('voluntary_rank_7d').source, 'usage');
  assert.equal(metrics.get('logging_three_days').unit, 'percent');
  assert.equal(metrics.get('repeat_log_median_ms').unit, 'milliseconds');
  assert.equal(metrics.get('rec_loved_rate').source, 'recommendations');
});
