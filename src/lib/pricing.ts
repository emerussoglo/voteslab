export type CommissionRates = {
  vote: number;
  ticket: number;
  donation: number;
};

export const getCommission = (amount: number, rate: number) =>
  Math.round(Math.max(0, amount) * rate / 100);
