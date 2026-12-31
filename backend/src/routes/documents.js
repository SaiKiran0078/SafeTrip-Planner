import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import db from "../db/knex.js";
import { config } from "../config/index.js";
import { AppError, asyncHandler } from "../utils/helpers.js";

const router = Router({ mergeParams: true });

const ALLOWED = new Set(["application/pdf", "image/png", "image/jpeg", "text/plain"]);

fs.mkdirSync(config.uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, config.uploadDir),
    // Random stored name: never trust the user's filename on disk.
    filename: (_req, file, cb) =>
      cb(null, crypto.randomBytes(16).toString("hex") + path.extname(file.originalname).toLowerCase()),
  }),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    ALLOWED.has(file.mimetype) ? cb(null, true) : cb(new AppError(415, "Only PDF, PNG, JPEG or TXT files are allowed")),
});

const present = (d) => ({
  id: d.id,
  name: d.original_name,
  mimeType: d.mime_type,
  sizeBytes: d.size_bytes,
  uploadedBy: d.uploaded_by,
  createdAt: d.created_at,
});

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const docs = await db("documents").where({ trip_id: req.trip.id }).orderBy("id", "desc");
    res.json({ documents: docs.map(present) });
  })
);

router.post("/", upload.single("file"), asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError(400, 'Attach a file in the "file" field');
  const [row] = await db("documents")
    .insert({
      trip_id: req.trip.id,
      uploaded_by: req.user.id,
      original_name: req.file.originalname.slice(0, 255),
      stored_name: req.file.filename,
      mime_type: req.file.mimetype,
      size_bytes: req.file.size,
    })
    .returning("id");
  const id = typeof row === "object" ? row.id : row;
  res.status(201).json({ document: present(await db("documents").where({ id }).first()) });
}));

router.get(
  "/:docId/download",
  asyncHandler(async (req, res) => {
    const doc = await db("documents").where({ id: req.params.docId, trip_id: req.trip.id }).first();
    if (!doc) throw new AppError(404, "Document not found");
    res.download(path.resolve(config.uploadDir, doc.stored_name), doc.original_name);
  })
);

router.delete(
  "/:docId",
  asyncHandler(async (req, res) => {
    const doc = await db("documents").where({ id: req.params.docId, trip_id: req.trip.id }).first();
    if (!doc) throw new AppError(404, "Document not found");
    if (doc.uploaded_by !== req.user.id && req.membership.role !== "owner") {
      throw new AppError(403, "Only the uploader or the trip owner can delete this document");
    }
    await db("documents").where({ id: doc.id }).del();
    fs.rm(path.resolve(config.uploadDir, doc.stored_name), { force: true }, () => {});
    res.status(204).end();
  })
);

export default router;
