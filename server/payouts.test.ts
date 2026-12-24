import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePayoutAmounts } from './payouts.ts';

test('vote withdrawals deduct 15 percent', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 10000, 0), {
    voteAmount: 10000,
    ticketAmount: 0,
    commissionAmount: 1500,
    netAmount: 8500,
  });
});

test('ticket withdrawals deduct 10 percent', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 0, 10000), {
    voteAmount: 0,
    ticketAmount: 10000,
    commissionAmount: 1000,
    netAmount: 9000,
  });
});

test('mixed withdrawals apply the product-specific rate to each allocated part', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 5000, 5000), {
    voteAmount: 5000,
    ticketAmount: 5000,
    commissionAmount: 1250,
    netAmount: 8750,
  });
});
