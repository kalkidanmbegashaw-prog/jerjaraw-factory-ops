import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { eq, sql } from "drizzle-orm";
import {
  CreateItemSchema,
  CreateMovementSchema,
} from "@factory-ops/shared/inventory";
import { db } from "../../db";
import { items, stockMovements } from "../../db/schema";
import { requireAuth, requireRole, type AuthUser } from "../../middleware/auth";

export const inventoryRoutes = new Hono<{ Variables: { user: AuthUser } }>();

inventoryRoutes.use("*", requireAuth);

function normalizeSignedQuantity(type: string, qty: number): number {
  const abs = Math.abs(qty);
  switch (type) {
    case "purchase_in":
    case "production_output":
      return abs;
    case "production_consume":
    case "sale_out":
    case "scrap_waste":
      return -abs;
    case "manual_adjustment":
      return qty;
    default:
      return qty;
  }
}

inventoryRoutes.get("/stock", async (c) => {
  const itemTypeFilter = c.req.query("itemType");

  const rows = await db
    .select({
      itemId: items.id,
      sku: items.sku,
      name: items.name,
      itemType: items.itemType,
      unit: items.unit,
      reorderLevel: items.reorderLevel,
      qtyOnHand: sql<string>`COALESCE(SUM(${stockMovements.quantity}), 0)`,
    })
    .from(items)
    .leftJoin(stockMovements, eq(stockMovements.itemId, items.id))
    .where(
      itemTypeFilter
        ? sql`${items.isActive} = TRUE AND ${items.itemType} = ${itemTypeFilter}`
        : eq(items.isActive, true)
    )
    .groupBy(items.id);

  const data = rows.map((row) => {
    const qty = Number(row.qtyOnHand);
    const reorder = Number(row.reorderLevel);
    return {
      ...row,
      qtyOnHand: qty,
      reorderLevel: reorder,
      isLowStock: qty <= reorder,
    };
  });

  return c.json({ data });
});

inventoryRoutes.post(
  "/items",
  requireRole(["owner", "storekeeper"]),
  zValidator("json", CreateItemSchema),
  async (c) => {
    const input = c.req.valid("json");

    const [created] = await db
      .insert(items)
      .values({
        sku: input.sku,
        name: input.name,
        itemType: input.itemType,
        unit: input.unit,
        reorderLevel: String(input.reorderLevel),
        standardCost: String(input.standardCost),
      })
      .returning();

    return c.json({ data: created }, 201);
  }
);

inventoryRoutes.post(
  "/movements",
  requireRole(["owner", "storekeeper", "supervisor"]),
  zValidator("json", CreateMovementSchema),
  async (c) => {
    const input = c.req.valid("json");
    const user = c.get("user");

    const existing = await db.query.stockMovements.findFirst({
      where: eq(stockMovements.clientRequestId, input.clientRequestId),
    });
    if (existing) {
      return c.json({ data: existing, deduplicated: true }, 200);
    }

    const signedQty = normalizeSignedQuantity(input.movementType, input.quantity);

    const [movement] = await db
      .insert(stockMovements)
      .values({
        clientRequestId: input.clientRequestId,
        itemId: input.itemId,
        movementType: input.movementType,
        quantity: String(signedQty),
        unitCost: input.unitCost !== undefined ? String(input.unitCost) : null,
        notes: input.notes ?? null,
        createdBy: user.id,
      })
      .returning();

    return c.json({ data: movement, deduplicated: false }, 201);
  }
);
