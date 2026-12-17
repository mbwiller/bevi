import assert from 'node:assert/strict';
import test from 'node:test';
import { isDrinkOrder, ORDER_TEXT_LIMITS } from '../src/orders.ts';

test('as served, zero sweetness, no ice, and custom values survive', () => {
  for (const order of [{}, { sweetness: 0, ice: 'none' }, {
    sweetness: 100, milk: 'Oat', size: '16 oz', toppings: 'Aloe, boba', ice: 'light', extras: 'Half caf',
  }]) assert.equal(isDrinkOrder(order), true);
});

test('unstructured or invalid preparations cannot slip into a post or private usual', () => {
  for (const order of [
    undefined, null, [], 'normal', new Date(), { venue: 'home' }, { ice: 'dry' }, { ice: null },
    { milk: ' ' }, { extras: 'two\nlines' }, { size: false }, { toppings: ' x' }, { sweetness: null },
    { sweetness: NaN }, { sweetness: 2.5 }, { sweetness: -1 }, { sweetness: 101 }, { sweetness: '0' },
  ]) assert.equal(isDrinkOrder(order), false);
});

test('single-line text bounds count code points', () => {
  for (const [field, max] of Object.entries(ORDER_TEXT_LIMITS)) {
    assert.equal(isDrinkOrder({ [field]: '𐐀'.repeat(max) }), true);
    assert.equal(isDrinkOrder({ [field]: '𐐀'.repeat(max + 1) }), false);
  }
});
