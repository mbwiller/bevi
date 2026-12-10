import { test } from 'node:test';
import assert from 'node:assert/strict';
import { referenceShape, selectStyleReferences } from './style-ref-selection.ts';

test('growing beyond twenty generic icons preserves all shapes within the worker limit', () => {
  const records = [
    ...Array.from({ length: 30 }, (_, i) => ({ slug: `boba-${i}`, brand: 'Generic' })),
    { slug: 'generic-house-white-chardonnay', brand: 'Generic' },
    { slug: 'generic-old-fashioned', brand: 'Generic' },
    { slug: 'branded-soda', brand: 'A brand' },
  ];
  const selected = selectStyleReferences(records);
  assert.equal(selected.length, 20);
  assert.deepEqual(selectStyleReferences([...records].reverse()), selected);
  assert.deepEqual(new Set(selected.map(referenceShape)), new Set(['stemmed', 'rocks', 'tall-glass']));
  assert.ok(selected.every((r) => r.brand === 'Generic'));
  assert.equal(new Set(selected.map((r) => r.slug)).size, 20);
});

test('all generic wines teach a stemmed serving, including the pre-existing red', () => {
  for (const slug of ['generic-house-red-cabernet-sauvignon', 'generic-house-white-chardonnay',
    'generic-prosecco', 'generic-pinot-grigio', 'generic-rose']) {
    assert.equal(referenceShape({ slug }), 'stemmed');
  }
});

test('reference sets fail locally before publishing an unusable index', () => {
  assert.throws(() => selectStyleReferences([{ slug: 'a', brand: 'Other' }]), /three unbranded/);
  assert.throws(() => selectStyleReferences(Array.from({ length: 3 }, () => ({ slug: 'same', brand: 'Generic' }))), /Duplicate/);
});
