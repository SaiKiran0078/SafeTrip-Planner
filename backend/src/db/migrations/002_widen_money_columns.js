/** Widen monetary columns so valid budgets and expenses cannot overflow 32-bit integers. */
export async function up(knex) {
  await knex.schema.alterTable("trips", (table) => {
    table.bigInteger("budget_minor").notNullable().defaultTo(0).alter();
  });
  await knex.schema.alterTable("expenses", (table) => {
    table.bigInteger("amount_minor").notNullable().alter();
  });
  await knex.schema.alterTable("expense_splits", (table) => {
    table.bigInteger("share_minor").notNullable().alter();
  });
}

export async function down(knex) {
  await knex.schema.alterTable("expense_splits", (table) => {
    table.integer("share_minor").notNullable().alter();
  });
  await knex.schema.alterTable("expenses", (table) => {
    table.integer("amount_minor").notNullable().alter();
  });
  await knex.schema.alterTable("trips", (table) => {
    table.integer("budget_minor").notNullable().defaultTo(0).alter();
  });
}
