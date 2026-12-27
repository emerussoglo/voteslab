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
  return {
    voteAmount,
    ticketAmount,
    donationAmount,
    commissionAmount: 0,
    netAmount: amount,
  };
}
