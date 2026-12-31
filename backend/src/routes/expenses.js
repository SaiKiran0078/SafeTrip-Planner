import { Router } from "express";
import { z } from "zod";
import db from "../db/knex.js";
import { AppError, asyncHandler, toMinor } from "../utils/helpers.js";
import { getExpenseSummary, getMembers } from "../services/tripData.js";
import { splitEqual } from "../services/settlement.js";

const router = Router({ mergeParams: true });

export const CATEGORIES = ["transport", "stay", "food", "activities", "shopping", "other"];

const expenseSchema = z.object({
  description: z.string().trim().min(1).max(200),
  category: z.enum(CATEGORIES).default("other"),
  amount: z.number().positive().max(100_000_000),
  spentOn: z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v, "Use a real date in YYYY-MM-DD format"),
  paidBy: z.number().int().optional(), // defaults to the caller
  splitAmong: z.array(z.number().int()).min(1).optional(), // defaults to everyone
});

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json(await getExpenseSummary(req.trip));
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = expenseSchema.parse(req.body);
    const members = await getMembers(req.trip.id);
    const memberIds = members.map((m) => m.id);
    const paidBy = body.paidBy ?? req.user.id;
    const splitAmong = [...new Set(body.splitAmong ?? memberIds)];

    if (![paidBy, ...splitAmong].every((id) => memberIds.includes(id))) {
      throw new AppError(400, "paidBy and splitAmong must all be trip members");
    }

    const amountMinor = toMinor(body.amount);
    const shares = splitEqual(amountMinor, splitAmong);

    const expenseId = await db.transaction(async (trx) => {
      const [row] = await trx("expenses")
        .insert({
          trip_id: req.trip.id,
          paid_by: paidBy,
          description: body.description,
          category: body.category,
          amount_minor: amountMinor,
          spent_on: body.spentOn,
        })
        .returning("id");
      const id = typeof row === "object" ? row.id : row;
      await trx("expense_splits").insert(
        shares.map((s) => ({ expense_id: id, user_id: s.userId, share_minor: s.share }))
      );
      return id;
    });
    res.status(201).json({ id: expenseId, summary: await getExpenseSummary(req.trip) });
  })
);

/** Correct an expense. The payer or the trip owner may change it; shares are worked out again. */
router.patch(
  "/:expenseId",
  asyncHandler(async (req, res) => {
    const expense = await db("expenses").where({ id: req.params.expenseId, trip_id: req.trip.id }).first();
    if (!expense) throw new AppError(404, "Expense not found");
    if (expense.paid_by !== req.user.id && req.membership.role !== "owner") {
      throw new AppError(403, "Only the payer or the trip owner can change this expense");
    }
    const body = expenseSchema.extend({ category: z.enum(CATEGORIES) }).partial().parse(req.body);
    const memberIds = (await getMembers(req.trip.id)).map((m) => m.id);
    const current = (await db("expense_splits").where({ expense_id: expense.id }).select("user_id")).map((s) => s.user_id);
    const paidBy = body.paidBy ?? expense.paid_by;
    const splitAmong = [...new Set(body.splitAmong ?? current)];
    if ((body.paidBy && !memberIds.includes(paidBy)) || (body.splitAmong && !splitAmong.every((id) => memberIds.includes(id)))) {
      throw new AppError(400, "paidBy and splitAmong must all be trip members");
    }
    const amountMinor = body.amount !== undefined ? toMinor(body.amount) : Number(expense.amount_minor);

    await db.transaction(async (trx) => {
      await trx("expenses").where({ id: expense.id }).update({
        paid_by: paidBy,
        amount_minor: amountMinor,
        ...(body.description !== undefined && { description: body.description }),
        ...(body.category !== undefined && { category: body.category }),
        ...(body.spentOn !== undefined && { spent_on: body.spentOn }),
      });
      await trx("expense_splits").where({ expense_id: expense.id }).del();
      await trx("expense_splits").insert(splitEqual(amountMinor, splitAmong).map((s) => ({ expense_id: expense.id, user_id: s.userId, share_minor: s.share })));
    });
    res.json({ summary: await getExpenseSummary(req.trip) });
  })
);

router.delete(
  "/:expenseId",
  asyncHandler(async (req, res) => {
    const expense = await db("expenses").where({ id: req.params.expenseId, trip_id: req.trip.id }).first();
    if (!expense) throw new AppError(404, "Expense not found");
    if (expense.paid_by !== req.user.id && req.membership.role !== "owner") {
      throw new AppError(403, "Only the payer or the trip owner can delete this expense");
    }
    await db("expenses").where({ id: expense.id }).del(); // splits cascade
    res.status(204).end();
  })
);

export default router;
