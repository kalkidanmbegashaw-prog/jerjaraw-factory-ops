import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { desc, eq, sql } from "drizzle-orm";
import {
  CreateLedgerEntrySchema,
  CreatePartySchema,
} from "@factory-ops/shared/parties";
import { db } from "../../db";
import { parties, partyLedgerEntries } from "../../db/schema";
import { requireAuth, requireRole, type AuthUser } from "../../middleware/auth";

export const partyRoutes = new Hono<{ Variables: { user: AuthUser } }>();

partyRoutes.use("*", requireAuth);
partyRoutes.use("*", requireRole(["owner", "accountant"]));

function normalizeSignedAmount(type: string, amount: number): number {
  const abs = Math.abs(amount);
  switch (type) {
    case "invoice":
    case "payment_made":
      return abs;
    case "payment_received":
    case "purchase_bill":
      return -abs;
    default:
      return abs;
  }
}

partyRoutes.get("/", async (c) => {
  const rows = await db
    .select({
      id: parties.id,
      name: parties.name,
      partyType: parties.partyType,
      phone: parties.phone,
      creditLimit: parties.creditLimit,
      netBalance: sql<string>`COALESCE(SUM(${partyLedgerEntries.amount}), 0)`,
    })
    .from(parties)
    .leftJoin(partyLedgerEntries, eq(partyLedgerEntries.partyId, parties.id))
    .groupBy(parties.id);

  const data = rows.map((r) => {
    const balance = Number(r.netBalance);
    return {
      ...r,
      creditLimit: Number(r.creditLimit),
      netBalance: balance,
      status: balance > 0 ? "receivable" : balance < 0 ? "payable" : "settled",
    };
  });

  return c.json({ data });
});

partyRoutes.post("/", zValidator("json", CreatePartySchema), async (c) => {
  const input = c.req.valid("json");
  const [created] = await db
    .insert(parties)
    .values({
      name: input.name,
      partyType: input.partyType,
      phone: input.phone ?? null,
      address: input.address ?? null,
      creditLimit: String(input.creditLimit),
    })
    .returning();

  return c.json({ data: created }, 201);
});

partyRoutes.get("/:id/ledger", async (c) => {
  const partyId = c.req.param("id");

  const [party] = await db.select().from(parties).where(eq(parties.id, partyId));
  if (!party) return c.json({ error: "Party not found" }, 404);

  const entries = await db
    .select()
    .from(partyLedgerEntries)
    .where(eq(partyLedgerEntries.partyId, partyId))
    .orderBy(desc(partyLedgerEntries.entryDate), desc(partyLedgerEntries.createdAt));

  const netBalance = entries.reduce((sum, e) => sum + Number(e.amount), 0);

  return c.json({
    data: {
      party,
      netBalance: Number(netBalance.toFixed(2)),
      entries: entries.map((e) => ({ ...e, amount: Number(e.amount) })),
    },
  });
});

partyRoutes.post(
  "/:id/entries",
  zValidator("json", CreateLedgerEntrySchema),
  async (c) => {
    const partyId = c.req.param("id");
    const input = c.req.valid("json");
    const user = c.get("user");

    const existing = await db.query.partyLedgerEntries.findFirst({
      where: eq(partyLedgerEntries.clientRequestId, input.clientRequestId),
    });
    if (existing) {
      return c.json({ data: existing, deduplicated: true }, 200);
    }

    const signedAmount = normalizeSignedAmount(input.entryType, input.amount);

    const [entry] = await db
      .insert(partyLedgerEntries)
      .values({
        clientRequestId: input.clientRequestId,
        partyId,
        entryType: input.entryType,
        amount: String(signedAmount),
        referenceNo: input.referenceNo ?? null,
        dueDate: input.dueDate ?? null,
        notes: input.notes ?? null,
        createdBy: user.id,
        ...(input.entryDate ? { entryDate: input.entryDate } : {}),
      })
      .returning();

    return c.json({ data: entry, deduplicated: false }, 201);
  }
);
