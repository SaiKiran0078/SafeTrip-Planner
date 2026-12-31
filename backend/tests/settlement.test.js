import test from "node:test";
import assert from "node:assert/strict";
import { computeBalances, simplifyDebts, splitEqual } from "../src/services/settlement.js";

test("splitEqual shares always add up to the total", () => {
  const shares = splitEqual(10000, [3, 1, 2]); // 100.00 / 3
  assert.equal(shares.reduce((s, x) => s + x.share, 0), 10000);
  assert.deepEqual(shares.map((s) => s.share), [3334, 3333, 3333]);
  assert.deepEqual(shares.map((s) => s.userId), [1, 2, 3]);
});

test("splitEqual with a single person gives them everything", () => {
  assert.deepEqual(splitEqual(999, [7]), [{ userId: 7, share: 999 }]);
});

test("computeBalances: payer is owed, others owe", () => {
  // Asha (1) pays 3000 for Asha, Ben, Chen
  const expenses = [{ paid_by: 1, amount_minor: 3000 }];
  const splits = [1, 2, 3].map((u) => ({ user_id: u, share_minor: 1000 }));
  const b = computeBalances(expenses, splits, [1, 2, 3]);
  assert.equal(b.get(1), 2000);
  assert.equal(b.get(2), -1000);
  assert.equal(b.get(3), -1000);
});

test("simplifyDebts settles everything with few payments", () => {
  const balances = new Map([[1, 2000], [2, -1000], [3, -1000]]);
  const pays = simplifyDebts(balances);
  assert.equal(pays.length, 2);
  assert.ok(pays.every((p) => p.to === 1 && p.amount === 1000));
});

test("simplifyDebts: after paying, every balance is zero", () => {
  const balances = new Map([[1, 5000], [2, -1500], [3, 700], [4, -4200]]);
  const net = new Map(balances);
  for (const p of simplifyDebts(balances)) {
    net.set(p.from, net.get(p.from) + p.amount);
    net.set(p.to, net.get(p.to) - p.amount);
  }
  assert.ok([...net.values()].every((v) => v === 0));
});

test("simplifyDebts returns nothing when everyone is square", () => {
  assert.deepEqual(simplifyDebts(new Map([[1, 0], [2, 0]])), []);
});
