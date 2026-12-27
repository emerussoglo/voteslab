import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePayoutAmounts } from './payouts.ts';

test('withdrawals do not deduct platform commission a second time', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 10000, 0), {
    voteAmount: 10000,
    ticketAmount: 0,
    donationAmount: 0,
    commissionAmount: 0,
    netAmount: 10000,
  });
});

test('mixed withdrawals allocate the requested amount without a second commission', () => {
  assert.deepEqual(calculatePayoutAmounts(30000, 10000, 10000, 10000), {
    voteAmount: 10000,
    ticketAmount: 10000,
    donationAmount: 10000,
    commissionAmount: 0,
    netAmount: 30000,
  });
});
