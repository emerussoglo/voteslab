import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePayoutAmounts } from './payouts.ts';

test('vote withdrawals deduct 12 percent', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 10000, 0), {
    voteAmount: 10000,
    ticketAmount: 0,
    donationAmount: 0,
    commissionAmount: 1200,
    netAmount: 8800,
  });
});

test('ticket withdrawals deduct 8 percent', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 0, 10000), {
    voteAmount: 0,
    ticketAmount: 10000,
    donationAmount: 0,
    commissionAmount: 800,
    netAmount: 9200,
  });
});

test('mixed withdrawals apply the product-specific rate to each allocated part', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 5000, 5000), {
    voteAmount: 5000,
    ticketAmount: 5000,
    donationAmount: 0,
    commissionAmount: 1000,
    netAmount: 9000,
  });
});

test('donation withdrawals deduct 8 percent', () => {
  assert.deepEqual(calculatePayoutAmounts(10000, 0, 0, 10000), {
    voteAmount: 0,
    ticketAmount: 0,
    donationAmount: 10000,
    commissionAmount: 800,
    netAmount: 9200,
  });
});

test('mixed withdrawals allocate donations and use each service commission', () => {
  assert.deepEqual(calculatePayoutAmounts(30000, 10000, 10000, 10000), {
    voteAmount: 10000,
    ticketAmount: 10000,
    donationAmount: 10000,
    commissionAmount: 2800,
    netAmount: 27200,
  });
});
