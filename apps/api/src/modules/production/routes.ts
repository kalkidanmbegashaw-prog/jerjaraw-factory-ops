import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { desc, eq } from "drizzle-orm";
import {
  CreateBomSchema,
  CreateProductionRunSchema,
} from "@factory-ops/shared/production";
import { db } from "../../db";
import {
  bomHeaders,
  bomLines,
  items,
  productionRuns,
  stockMovements,
} from "../../db/schema";
import { requireAuth, requireRole, type AuthUser } from "../../middleware/auth";

export const productionRoutes = new Hono<{ Variables: { user: AuthUser } }>();

productionRoutes.use("*", requireAuth);

productionRoutes.get("/boms", async (c) => {
  const headers = await db
    .select({
      id: bomHeaders.id,
      finishedItemId: bomHeaders.finishedItemId,
      finishedItemName: items.name,
      finishedItemSku: items.sku,
      finishedItemUnit: items.unit,
      batchOutputQty: bomHeaders.batchOutputQty,
    })
    .from(bomHeaders)
    .innerJoin(items, eq(items.id, bomHeaders.finishedItemId))
    .where(eq(bomHeaders.isActive, true));

  const lines = await db
    .select({
      bomId: bomLines.bomId,
      rawItemId: bomLines.rawItemId,
      rawItemName: items.name,
      rawItemUnit: items.unit,
      requiredQty: bomLines.requiredQty,
    })
    .from(bomLines)
    .innerJoin(items, eq(items.id, bomLines.rawItemId));

  const data = headers.map((h) => ({
    ...h,
    batchOutputQty: Number(h.batchOutputQty),
    lines: lines
      .filter((l) => l.bomId === h.id)
      .map((l) => ({ ...l, requiredQty: Number(l.requiredQty) })),
  }));

  return c.json({ data });
});

productionRoutes.post(
  "/boms",
  requireRole(["owner"]),
  zValidator("json", CreateBomSchema),
  async (c) => {
    const input = c.req.valid("json");

    const created = await db.transaction(async (tx) => {
      const [header] = await tx
        .insert(bomHeaders)
        .values({
          finishedItemId: input.finishedItemId,
          batchOutputQty: String(input.batchOutputQty),
        })
        .returning();

      const insertedLines = await tx
        .insert(bomLines)
        .values(
          input.lines.map((line) => ({
            bomId: header.id,
            rawItemId: line.rawItemId,
            requiredQty: String(line.requiredQty),
          }))
        )
        .returning();

      return { ...header, lines: insertedLines };
    });

    return c.json({ data: created }, 201);
  }
);

productionRoutes.post(
  "/runs",
  requireRole(["owner", "supervisor"]),
  zValidator("json", CreateProductionRunSchema),
  async (c) => {
    const input = c.req.valid("json");
    const user = c.get("user");

    const existing = await db.query.productionRuns.findFirst({
      where: eq(productionRuns.clientRequestId, input.clientRequestId),
    });
    if (existing) {
      return c.json({ data: existing, deduplicated: true }, 200);
    }

    const result = await db.transaction(async (tx) => {
      const [bom] = await tx
        .select()
        .from(bomHeaders)
        .where(eq(bomHeaders.id, input.bomId));

      if (!bom || !bom.isActive) {
        throw new Error("BOM_NOT_FOUND");
      }

      const recipeLines = await tx
        .select()
        .from(bomLines)
        .where(eq(bomLines.bomId, bom.id));

      const [run] = await tx
        .insert(productionRuns)
        .values({
          clientRequestId: input.clientRequestId,
          bomId: bom.id,
          shiftName: input.shiftName,
          targetQty: String(input.targetQty),
          actualGoodQty: String(input.actualGoodQty),
          scrapQty: String(input.scrapQty),
          machineOrLine: input.machineOrLine ?? null,
          notes: input.notes ?? null,
          loggedBy: user.id,
          ...(input.runDate ? { runDate: input.runDate } : {}),
        })
        .returning();

      const totalProcessed = input.actualGoodQty + input.scrapQty;
      const batchMultiplier = totalProcessed / Number(bom.batchOutputQty);
      const overrideMap = new Map(
        (input.materialOverrides ?? []).map((o) => [o.rawItemId, o.actualConsumedQty])
      );

      const movementsToInsert: (typeof stockMovements.$inferInsert)[] = [];

      for (const line of recipeLines) {
        const consumedQty =
          overrideMap.get(line.rawItemId) ??
          Number((Number(line.requiredQty) * batchMultiplier).toFixed(3));

        if (consumedQty > 0) {
          movementsToInsert.push({
            itemId: line.rawItemId,
            movementType: "production_consume",
            quantity: String(-consumedQty),
            referenceId: run.id,
            notes: `Consumed in ${input.shiftName} (${input.machineOrLine ?? "Line"})`,
            createdBy: user.id,
          });
        }
      }

      if (input.actualGoodQty > 0) {
        movementsToInsert.push({
          itemId: bom.finishedItemId,
          movementType: "production_output",
          quantity: String(input.actualGoodQty),
          referenceId: run.id,
          notes: `Output from ${input.shiftName}`,
          createdBy: user.id,
        });
      }

      if (movementsToInsert.length > 0) {
        await tx.insert(stockMovements).values(movementsToInsert);
      }

      return { run, movementsCreated: movementsToInsert.length };
    });

    return c.json(
      { data: result.run, movementsCreated: result.movementsCreated, deduplicated: false },
      201
    );
  }
);

productionRoutes.get("/runs", async (c) => {
  const rows = await db
    .select({
      id: productionRuns.id,
      runDate: productionRuns.runDate,
      shiftName: productionRuns.shiftName,
      machineOrLine: productionRuns.machineOrLine,
      finishedItemName: items.name,
      unit: items.unit,
      targetQty: productionRuns.targetQty,
      actualGoodQty: productionRuns.actualGoodQty,
      scrapQty: productionRuns.scrapQty,
    })
    .from(productionRuns)
    .innerJoin(bomHeaders, eq(bomHeaders.id, productionRuns.bomId))
    .innerJoin(items, eq(items.id, bomHeaders.finishedItemId))
    .orderBy(desc(productionRuns.createdAt))
    .limit(50);

  const data = rows.map((r) => {
    const good = Number(r.actualGoodQty);
    const scrap = Number(r.scrapQty);
    const target = Number(r.targetQty);
    const total = good + scrap;
    return {
      ...r,
      targetQty: target,
      actualGoodQty: good,
      scrapQty: scrap,
      targetAchievementPct: target > 0 ? Number(((good / target) * 100).toFixed(1)) : 0,
      scrapPct: total > 0 ? Number(((scrap / total) * 100).toFixed(1)) : 0,
    };
  });

  return c.json({ data });
});
