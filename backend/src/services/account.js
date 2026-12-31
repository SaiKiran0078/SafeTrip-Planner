import db from "../db/knex.js";
import { removeUploads } from "./files.js";

/**
 * Deletes a person's account. Trips they own go completely, as do their uploaded files and votes.
 * In other people's trips, shared expenses must still add up, so their name there becomes
 * "Former member" and the account is stripped of name, email and password.
 */
export async function deleteAccount(userId) {
  const files = await db.transaction(async (trx) => {
    const owned = trx("trips").where({ owner_id: userId }).select("id");
    const docs = await trx("documents").where({ uploaded_by: userId }).orWhereIn("trip_id", owned.clone()).select("stored_name");
    await trx("trips").where({ owner_id: userId }).del();
    await trx("documents").where({ uploaded_by: userId }).del();
    await trx("trip_poll_votes").where({ user_id: userId }).del();

    // Leave the trips where no money is recorded against them.
    const paid = trx("expenses").where({ paid_by: userId }).select("trip_id");
    const shared = trx("expense_splits as s").join("expenses as e", "e.id", "s.expense_id").where("s.user_id", userId).select("e.trip_id");
    await trx("trip_members").where({ user_id: userId }).whereNotIn("trip_id", paid).whereNotIn("trip_id", shared).del();

    await trx("users").where({ id: userId }).update({
      name: "Former member",
      email: `deleted-${userId}@deleted.invalid`,
      password_hash: "!",
      deleted_at: trx.fn.now(),
    }).increment("token_version", 1);
    return docs;
  });
  removeUploads(files);
}
