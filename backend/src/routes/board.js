import { Router } from "express";
import { z } from "zod";
import db from "../db/knex.js";
import { AppError, asyncHandler } from "../utils/helpers.js";

/** Shared trip board: notes everyone can read, and single-choice polls to settle group decisions. */
const router = Router({ mergeParams: true });

const noteBody = z.string().trim().min(1).max(1000);
const pollSchema = z.object({
  question: z.string().trim().min(3).max(200),
  options: z
    .array(z.string().trim().min(1).max(80))
    .min(2)
    .max(6)
    .refine((list) => new Set(list.map((o) => o.toLowerCase())).size === list.length, "Options must be different"),
});

const canManage = (req, ownerId) => req.membership.role === "owner" || ownerId === req.user.id;

async function findRow(table, req, id, label) {
  const row = await db(table).where({ id: Number(id) || 0, trip_id: req.trip.id }).first();
  if (!row) throw new AppError(404, `${label} not found`);
  return row;
}

async function loadBoard(req) {
  const notes = await db("trip_notes as n")
    .join("users as u", "u.id", "n.author_id")
    .where("n.trip_id", req.trip.id)
    .select("n.id", "n.body", "n.pinned", "n.author_id", "n.created_at", "u.name")
    .orderBy([{ column: "n.pinned", order: "desc" }, { column: "n.id", order: "desc" }]);

  const polls = await db("trip_polls").where({ trip_id: req.trip.id }).orderBy("id", "desc");
  // Only current members' votes count, so someone who left no longer sways a decision.
  const votes = polls.length
    ? await db("trip_poll_votes as v")
        .join("trip_members as m", "m.user_id", "v.user_id")
        .join("users as u", "u.id", "v.user_id")
        .where("m.trip_id", req.trip.id)
        .whereIn("v.poll_id", polls.map((p) => p.id))
        .select("v.poll_id", "v.user_id", "v.option_index", "u.name")
    : [];

  return {
    notes: notes.map((n) => ({ id: n.id, body: n.body, pinned: Boolean(n.pinned), authorId: n.author_id, authorName: n.name, createdAt: n.created_at })),
    polls: polls.map((p) => {
      const mine = votes.filter((v) => v.poll_id === p.id);
      return {
        id: p.id,
        question: p.question,
        closed: Boolean(p.closed),
        createdBy: p.created_by,
        totalVotes: mine.length,
        myVote: mine.find((v) => v.user_id === req.user.id)?.option_index ?? null,
        options: JSON.parse(p.options).map((label, index) => ({
          label,
          voters: mine.filter((v) => v.option_index === index).map((v) => v.name),
        })),
      };
    }),
  };
}

const sendBoard = async (req, res, status = 200) => res.status(status).json(await loadBoard(req));

router.get("/", asyncHandler((req, res) => sendBoard(req, res)));

router.post(
  "/notes",
  asyncHandler(async (req, res) => {
    const { body } = z.object({ body: noteBody }).parse(req.body);
    await db("trip_notes").insert({ trip_id: req.trip.id, author_id: req.user.id, body });
    await sendBoard(req, res, 201);
  })
);

router.patch(
  "/notes/:noteId",
  asyncHandler(async (req, res) => {
    const change = z.object({ body: noteBody.optional(), pinned: z.boolean().optional() }).parse(req.body);
    const note = await findRow("trip_notes", req, req.params.noteId, "Note");
    // Anyone may pin; only the author may rewrite their words.
    if (change.body !== undefined && note.author_id !== req.user.id) throw new AppError(403, "Only the author can edit this note");
    if (Object.keys(change).length) await db("trip_notes").where({ id: note.id }).update(change);
    await sendBoard(req, res);
  })
);

router.delete(
  "/notes/:noteId",
  asyncHandler(async (req, res) => {
    const note = await findRow("trip_notes", req, req.params.noteId, "Note");
    if (!canManage(req, note.author_id)) throw new AppError(403, "Only the author or trip owner can delete this note");
    await db("trip_notes").where({ id: note.id }).del();
    res.status(204).end();
  })
);

router.post(
  "/polls",
  asyncHandler(async (req, res) => {
    const { question, options } = pollSchema.parse(req.body);
    await db("trip_polls").insert({ trip_id: req.trip.id, created_by: req.user.id, question, options: JSON.stringify(options) });
    await sendBoard(req, res, 201);
  })
);

/** PUT /polls/:pollId/vote { option: index | null } – null withdraws the vote. */
router.put(
  "/polls/:pollId/vote",
  asyncHandler(async (req, res) => {
    const { option } = z.object({ option: z.number().int().min(0).max(5).nullable() }).parse(req.body);
    const poll = await findRow("trip_polls", req, req.params.pollId, "Poll");
    if (poll.closed) throw new AppError(409, "This poll is closed");
    if (option !== null && option >= JSON.parse(poll.options).length) throw new AppError(400, "That option does not exist");
    const key = { poll_id: poll.id, user_id: req.user.id };
    if (option === null) await db("trip_poll_votes").where(key).del();
    else await db("trip_poll_votes").insert({ ...key, option_index: option }).onConflict(["poll_id", "user_id"]).merge();
    await sendBoard(req, res);
  })
);

router.patch(
  "/polls/:pollId",
  asyncHandler(async (req, res) => {
    const { closed } = z.object({ closed: z.boolean() }).parse(req.body);
    const poll = await findRow("trip_polls", req, req.params.pollId, "Poll");
    if (!canManage(req, poll.created_by)) throw new AppError(403, "Only the creator or trip owner can close this poll");
    await db("trip_polls").where({ id: poll.id }).update({ closed });
    await sendBoard(req, res);
  })
);

router.delete(
  "/polls/:pollId",
  asyncHandler(async (req, res) => {
    const poll = await findRow("trip_polls", req, req.params.pollId, "Poll");
    if (!canManage(req, poll.created_by)) throw new AppError(403, "Only the creator or trip owner can delete this poll");
    await db("trip_polls").where({ id: poll.id }).del();
    res.status(204).end();
  })
);

export default router;
