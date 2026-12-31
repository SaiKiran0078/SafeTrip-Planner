import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import db from "../db/knex.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../utils/helpers.js";
import { deleteAccount } from "../services/account.js";

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100),
});
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const { name, email, password } = registerSchema.parse(req.body);
    if (await db("users").where({ email }).first()) throw new AppError(409, "Email already registered");

    const password_hash = await bcrypt.hash(password, 10);
    const [row] = await db("users").insert({ name, email, password_hash }).returning("id");
    const id = typeof row === "object" ? row.id : row;
    res.status(201).json({ token: signToken(id), user: { id, name, email } });
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await db("users").where({ email }).first();
    // Same message for unknown email and wrong password: don't reveal which accounts exist.
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new AppError(401, "Invalid email or password");
    }
    res.json({ token: signToken(user.id, user.token_version), user: { id: user.id, name: user.name, email: user.email } });
  })
);

router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

const passwordSchema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(100) });
const deleteSchema = z.object({ password: z.string().min(1) });

/** 400 rather than 401: a typing mistake here must not end the session. */
async function checkPassword(userId, password) {
  const row = await db("users").where({ id: userId }).first("password_hash", "token_version");
  if (!(await bcrypt.compare(password, row.password_hash))) throw new AppError(400, "That password is not correct");
  return row;
}

router.put(
  "/password",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = passwordSchema.parse(req.body);
    const { token_version } = await checkPassword(req.user.id, currentPassword);
    const version = token_version + 1;
    await db("users").where({ id: req.user.id }).update({ password_hash: await bcrypt.hash(newPassword, 10), token_version: version });
    res.json({ token: signToken(req.user.id, version) });
  })
);

router.delete(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    await checkPassword(req.user.id, deleteSchema.parse(req.body).password);
    await deleteAccount(req.user.id);
    res.status(204).end();
  })
);

export default router;
