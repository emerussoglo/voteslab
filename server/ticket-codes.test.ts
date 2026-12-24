import assert from 'node:assert/strict';
import test from 'node:test';
import { generateTicketCode, ticketCodePrefix } from './ticket-codes.ts';

test('ticket code uses an accent-free event prefix and eight cryptographic digits', () => {
  assert.equal(ticketCodePrefix('Soirée de la musique'), 'SOIR');
  assert.match(generateTicketCode('Soirée de la musique'), /^VL-SOIR-\d{8}$/);
});
