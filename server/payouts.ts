import {
  DONATION_COMMISSION_PERCENT,
  TICKET_COMMISSION_PERCENT,
  VOTE_COMMISSION_PERCENT,
} from './config.ts';

export function calculatePayoutAmounts(
  amount: number,
  voteBalance: number,
  ticketBalance: number,
  donationBalance = 0,
) {
  const votes = Math.max(0, Math.floor(voteBalance));
  const tickets = Math.max(0, Math.floor(ticketBalance));
  const donations = Math.max(0, Math.floor(donationBalance));
  const eligibleTotal = votes + tickets + donations;
  const voteAmount = eligibleTotal > 0
    ? Math.min(amount, Math.round((amount * votes) / eligibleTotal))
    : 0;
  const ticketAmount = eligibleTotal > 0
    ? Math.min(amount - voteAmount, Math.round((amount * tickets) / eligibleTotal))
    : 0;
  const donationAmount = amount - voteAmount - ticketAmount;
  const commissionAmount =
    Math.round((voteAmount * VOTE_COMMISSION_PERCENT) / 100) +
    Math.round((ticketAmount * TICKET_COMMISSION_PERCENT) / 100) +
    Math.round((donationAmount * DONATION_COMMISSION_PERCENT) / 100);

  return {
    voteAmount,
    ticketAmount,
    donationAmount,
    commissionAmount,
    netAmount: Math.max(0, amount - commissionAmount),
  };
}
