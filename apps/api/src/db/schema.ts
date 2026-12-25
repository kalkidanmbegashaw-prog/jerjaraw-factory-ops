import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  numeric,
  timestamp,
  date,
  index,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "owner",
  "accountant",
  "supervisor",
  "storekeeper",
]);

export const itemTypeEnum = pgEnum("item_type", [
  "raw_material",
  "packaging",
  "finished_good",
]);

export const movementTypeEnum = pgEnum("movement_type", [
  "purchase_in",
  "production_consume",
  "production_output",
  "sale_out",
  "scrap_waste",
  "manual_adjustment",
]);

export const partyTypeEnum = pgEnum("party_type", [
  "customer",
  "supplier",
  "both",
]);

export const ledgerEntryTypeEnum = pgEnum("ledger_entry_type", [
  "invoice",
  "purchase_bill",
  "payment_received",
  "payment_made",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull().unique(),
  pinHash: text("pin_hash").notNull(),
  role: userRoleEnum("role").notNull().default("supervisor"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const items = pgTable("items", {
  id: uuid("id").defaultRandom().primaryKey(),
  sku: text("sku").notNull().unique(),
  name: text("name").notNull(),
  itemType: itemTypeEnum("item_type").notNull(),
  unit: text("unit").notNull(),
  reorderLevel: numeric("reorder_level", { precision: 12, scale: 3 })
    .notNull()
    .default("0"),
  standardCost: numeric("standard_cost", { precision: 12, scale: 2 })
    .notNull()
    .default("0"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientRequestId: uuid("client_request_id").unique(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    movementType: movementTypeEnum("movement_type").notNull(),
    quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 12, scale: 2 }),
    referenceId: uuid("reference_id"),
    notes: text("notes"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_stock_movements_item_date").on(table.itemId, table.occurredAt),
  ]
);

export const bomHeaders = pgTable("bom_headers", {
  id: uuid("id").defaultRandom().primaryKey(),
  finishedItemId: uuid("finished_item_id")
    .notNull()
    .references(() => items.id),
  batchOutputQty: numeric("batch_output_qty", { precision: 12, scale: 3 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const bomLines = pgTable("bom_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  bomId: uuid("bom_id")
    .notNull()
    .references(() => bomHeaders.id, { onDelete: "cascade" }),
  rawItemId: uuid("raw_item_id")
    .notNull()
    .references(() => items.id),
  requiredQty: numeric("required_qty", { precision: 12, scale: 3 }).notNull(),
});

export const productionRuns = pgTable(
  "production_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientRequestId: uuid("client_request_id").notNull().unique(),
    bomId: uuid("bom_id")
      .notNull()
      .references(() => bomHeaders.id),
    shiftName: text("shift_name").notNull(),
    targetQty: numeric("target_qty", { precision: 12, scale: 3 }).notNull(),
    actualGoodQty: numeric("actual_good_qty", { precision: 12, scale: 3 }).notNull(),
    scrapQty: numeric("scrap_qty", { precision: 12, scale: 3 }).notNull().default("0"),
    machineOrLine: text("machine_or_line"),
    notes: text("notes"),
    loggedBy: uuid("logged_by")
      .notNull()
      .references(() => users.id),
    runDate: date("run_date").defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_production_runs_date").on(table.runDate)]
);

export const parties = pgTable("parties", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  partyType: partyTypeEnum("party_type").notNull(),
  phone: text("phone"),
  address: text("address"),
  creditLimit: numeric("credit_limit", { precision: 14, scale: 2 })
    .notNull()
    .default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const partyLedgerEntries = pgTable(
  "party_ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientRequestId: uuid("client_request_id").notNull().unique(),
    partyId: uuid("party_id")
      .notNull()
      .references(() => parties.id),
    entryType: ledgerEntryTypeEnum("entry_type").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    referenceNo: text("reference_no"),
    dueDate: date("due_date"),
    notes: text("notes"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    entryDate: date("entry_date").defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_party_ledger_party_date").on(table.partyId, table.entryDate),
  ]
);
