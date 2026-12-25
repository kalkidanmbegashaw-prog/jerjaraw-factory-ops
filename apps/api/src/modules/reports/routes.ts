import { Hono } from "hono";
import { eq, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  bomHeaders,
  items,
  partyLedgerEntries,
  productionRuns,
  stockMovements,
} from "../../db/schema";
import { requireAuth, requireRole, type AuthUser } from "../../middleware/auth";

export const reportRoutes = new Hono<{ Variables: { user: AuthUser } }>();

reportRoutes.use("*", requireAuth);
reportRoutes.use("*", requireRole(["owner", "accountant"]));

reportRoutes.get("/daily-summary", async (c) => {
  const targetDate =
    c.req.query("date") ?? new Date().toISOString().slice(0, 10);

  const runs = await db
    .select({
      shiftName: productionRuns.shiftName,
      machineOrLine: productionRuns.machineOrLine,
      productName: items.name,
      unit: items.unit,
      targetQty: productionRuns.targetQty,
      actualGoodQty: productionRuns.actualGoodQty,
      scrapQty: productionRuns.scrapQty,
    })
    .from(productionRuns)
    .innerJoin(bomHeaders, eq(bomHeaders.id, productionRuns.bomId))
    .innerJoin(items, eq(items.id, bomHeaders.finishedItemId))
    .where(eq(productionRuns.runDate, targetDate));

  const productionSummary = runs.map((r) => {
    const target = Number(r.targetQty);
    const good = Number(r.actualGoodQty);
    const scrap = Number(r.scrapQty);
    const total = good + scrap;
    return {
      ...r,
      targetQty: target,
      actualGoodQty: good,
      scrapQty: scrap,
      scrapPct: total > 0 ? Number(((scrap / total) * 100).toFixed(1)) : 0,
    };
  });

  const stockRows = await db
    .select({
      name: items.name,
      sku: items.sku,
      unit: items.unit,
      reorderLevel: items.reorderLevel,
      qtyOnHand: sql<string>`COALESCE(SUM(${stockMovements.quantity}), 0)`,
    })
    .from(items)
    .leftJoin(stockMovements, eq(stockMovements.itemId, items.id))
    .where(eq(items.isActive, true))
    .groupBy(items.id);

  const lowStockAlerts = stockRows
    .map((s) => ({
      name: s.name,
      sku: s.sku,
      unit: s.unit,
      qtyOnHand: Number(s.qtyOnHand),
      reorderLevel: Number(s.reorderLevel),
    }))
    .filter((s) => s.qtyOnHand <= s.reorderLevel);

  const ledgerRows = await db
    .select({
      entryType: partyLedgerEntries.entryType,
      total: sql<string>`COALESCE(SUM(ABS(${partyLedgerEntries.amount})), 0)`,
    })
    .from(partyLedgerEntries)
    .where(eq(partyLedgerEntries.entryDate, targetDate))
    .groupBy(partyLedgerEntries.entryType);

  const totalsByType = Object.fromEntries(
    ledgerRows.map((r) => [r.entryType, Number(r.total)])
  );

  const financials = {
    invoiced: totalsByType.invoice ?? 0,
    paymentsReceived: totalsByType.payment_received ?? 0,
    purchaseBills: totalsByType.purchase_bill ?? 0,
    paymentsMade: totalsByType.payment_made ?? 0,
  };

  const lines: string[] = [
    `*Daily Factory Summary (${targetDate})*`,
    "",
    `*Production (${productionSummary.length} runs):*`,
    ...(productionSummary.length > 0
      ? productionSummary.map(
          (p) =>
            `- ${p.productName} (${p.shiftName}): ${p.actualGoodQty}/${p.targetQty} ${p.unit} | Scrap: ${p.scrapQty} (${p.scrapPct}%)`
        )
      : ["- No production runs logged"]),
    "",
    `*Cash & Billing:*`,
    `- Sales Invoiced: ${financials.invoiced.toLocaleString()}`,
    `- Cash Collected: ${financials.paymentsReceived.toLocaleString()}`,
    `- Supplier Payments: ${financials.paymentsMade.toLocaleString()}`,
    "",
    `*Low Stock Alerts (${lowStockAlerts.length}):*`,
    ...(lowStockAlerts.length > 0
      ? lowStockAlerts.map(
          (a) => `- ${a.name}: ${a.qtyOnHand} ${a.unit} (Reorder <= ${a.reorderLevel})`
        )
      : ["- All stock levels healthy"]),
  ];

  return c.json({
    data: {
      date: targetDate,
      production: productionSummary,
      lowStockAlerts,
      financials,
      shareableText: lines.join("\n"),
    },
  });
});
