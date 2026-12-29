export function calculatePayoutAmounts(
  amount: number,
  voteBalance: number,
  ticketBalance: number,
  donationBalance = 0,
  votePercent = 10,
  ticketPercent = 8,
  donationPercent = 8,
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
    Math.round(voteAmount * votePercent / 100) +
    Math.round(ticketAmount * ticketPercent / 100) +
    Math.round(donationAmount * donationPercent / 100);
  return {
    voteAmount,
    ticketAmount,
    donationAmount,
    commissionAmount,
    netAmount: Math.max(0, amount - commissionAmount),
  };
}
