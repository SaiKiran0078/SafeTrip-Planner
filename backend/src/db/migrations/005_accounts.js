/** v3.3: sign-out of other devices on password change, and account deletion. */
export async function up(knex) {
  await knex.schema.alterTable("users", (t) => {
    t.integer("token_version").notNullable().defaultTo(0);
    t.timestamp("deleted_at").nullable();
  });
}

export async function down(knex) {
  await knex.schema.alterTable("users", (t) => {
    t.dropColumn("token_version");
    t.dropColumn("deleted_at");
  });
}
