/**
 * Expense-splitting maths. Pure functions - no DB, easy to unit test.
 * All amounts are integers in minor units.
 */

/**
 * Split `total` equally between users. Any leftover minor units
 * (e.g. 100 / 3 = 33 rem 1) go to the first users so the shares always sum to `total`.
 */
export function splitEqual(total, userIds) {
  const ids = [...userIds].sort((a, b) => a - b);
  const base = Math.floor(total / ids.length);
  const remainder = total - base * ids.length;
  return ids.map((userId, i) => ({ userId, share: base + (i < remainder ? 1 : 0) }));
}

/**
 * balance > 0  -> the group owes this person
 * balance < 0  -> this person owes the group
 */
export function computeBalances(expenses, splits, memberIds) {
  const balances = new Map(memberIds.map((id) => [id, 0]));
  for (const e of expenses) {
    balances.set(e.paid_by, (balances.get(e.paid_by) || 0) + e.amount_minor);
  }
  for (const s of splits) {
    balances.set(s.user_id, (balances.get(s.user_id) || 0) - s.share_minor);
  }
  return balances;
}

/**
 * Greedy debt simplification: repeatedly match the biggest debtor with the
 * biggest creditor. Produces at most (n - 1) payments.
 */
export function simplifyDebts(balances) {
  const creditors = [];
  const debtors = [];
  for (const [userId, amount] of balances) {
    if (amount > 0) creditors.push({ userId, amount });
    else if (amount < 0) debtors.push({ userId, amount: -amount });
  }
  const payments = [];
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    payments.push({ from: debtors[i].userId, to: creditors[j].userId, amount: pay });
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount === 0) i++;
    if (creditors[j].amount === 0) j++;
  }
  return payments;
}
