import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePayoutAmounts } from './payouts.ts';

test('withdrawals allocate and deduct the configured commission', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 10000, 0, 0, 10, 8, 8), {
    voteAmount: 10000,
    ticketAmount: 0,
    donationAmount: 0,
    commissionAmount: 1000,
    netAmount: 9000,
  });
});

test('mixed withdrawals allocate and deduct commissions by revenue type', () => {
  assert.deepEqual(calculatePayoutAmounts(30000, 10000, 10000, 10000, 10, 8, 8), {
    voteAmount: 10000,
    ticketAmount: 10000,
    donationAmount: 10000,
    commissionAmount: 2600,
    netAmount: 27400,
  });
});
