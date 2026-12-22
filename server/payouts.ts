import { TICKET_WITHDRAWAL_COMMISSION_BPS, VOTE_WITHDRAWAL_COMMISSION_BPS } from './config.ts';

export function calculatePayoutAmounts(amount: number, voteBalance: number, ticketBalance: number) {
  const votes = Math.max(0, Math.floor(voteBalance));
  const tickets = Math.max(0, Math.floor(ticketBalance));
  const eligibleTotal = votes + tickets;
  const voteAmount = eligibleTotal > 0
    ? Math.min(amount, Math.round((amount * votes) / eligibleTotal))
    : 0;
  const ticketAmount = amount - voteAmount;
  const commissionAmount =
    Math.round((voteAmount * VOTE_WITHDRAWAL_COMMISSION_BPS) / 10000) +
    Math.round((ticketAmount * TICKET_WITHDRAWAL_COMMISSION_BPS) / 10000);

  return {
    voteAmount,
    ticketAmount,
    commissionAmount,
    netAmount: Math.max(0, amount - commissionAmount),
  };
}
