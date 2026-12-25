import { describe, it, expect, beforeAll } from "vitest";
import { SignJWT } from "jose";
import crypto from "node:crypto";
import app from "../../index";
import { db } from "../../db";
import { users } from "../../db/schema";
import { hashPin } from "../auth/crypto";

async function makeToken(userId: string, role: string) {
  const secret = new TextEncoder().encode(process.env.AUTH_JWT_SECRET);
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setExpirationTime("1h")
    .sign(secret);
}

describe("Production Runs & Atomic Inventory Ledger", () => {
  let ownerToken: string;
  let supervisorToken: string;
  let storekeeperToken: string;
  let rawItemId: string;
  let finishedItemId: string;
  let bomId: string;

  beforeAll(async () => {
    const pinHash = hashPin("123456");
    const [owner] = await db
      .insert(users)
      .values({ fullName: "Test Owner", phone: `+2519000${Date.now()}1`, role: "owner", pinHash })
      .returning();
    const [sup] = await db
      .insert(users)
      .values({ fullName: "Test Sup", phone: `+2519000${Date.now()}2`, role: "supervisor", pinHash })
      .returning();
    const [sk] = await db
      .insert(users)
      .values({ fullName: "Test Store", phone: `+2519000${Date.now()}3`, role: "storekeeper", pinHash })
      .returning();

    ownerToken = await makeToken(owner.id, "owner");
    supervisorToken = await makeToken(sup.id, "supervisor");
    storekeeperToken = await makeToken(sk.id, "storekeeper");

    const rmRes = await app.request("/api/v1/inventory/items", {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        sku: `RM-${Date.now()}`,
        name: "PP Granules",
        itemType: "raw_material",
        unit: "kg",
        reorderLevel: 20,
      }),
    });
    rawItemId = (await rmRes.json()).data.id;

    const fgRes = await app.request("/api/v1/inventory/items", {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        sku: `FG-${Date.now()}`,
        name: "Plastic Crate",
        itemType: "finished_good",
        unit: "pcs",
        reorderLevel: 50,
      }),
    });
    finishedItemId = (await fgRes.json()).data.id;

    await app.request("/api/v1/inventory/movements", {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        clientRequestId: crypto.randomUUID(),
        itemId: rawItemId,
        movementType: "purchase_in",
        quantity: 100,
      }),
    });

    const bomRes = await app.request("/api/v1/production/boms", {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        finishedItemId,
        batchOutputQty: 100,
        lines: [{ rawItemId, requiredQty: 12 }],
      }),
    });
    bomId = (await bomRes.json()).data.id;
  });

  it("blocks storekeepers from creating BOM recipes (RBAC)", async () => {
    const res = await app.request("/api/v1/production/boms", {
      method: "POST",
      headers: { Authorization: `Bearer ${storekeeperToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        finishedItemId,
        batchOutputQty: 100,
        lines: [{ rawItemId, requiredQty: 12 }],
      }),
    });
    expect(res.status).toBe(403);
  });

  it("deducts raw materials for good+scrap, credits only good output, and is idempotent", async () => {
    const reqId = crypto.randomUUID();
    const payload = JSON.stringify({
      clientRequestId: reqId,
      bomId,
      shiftName: "Day Shift",
      targetQty: 100,
      actualGoodQty: 95,
      scrapQty: 5,
    });

    const res1 = await app.request("/api/v1/production/runs", {
      method: "POST",
      headers: { Authorization: `Bearer ${supervisorToken}`, "Content-Type": "application/json" },
      body: payload,
    });
    expect(res1.status).toBe(201);
    expect((await res1.json()).deduplicated).toBe(false);

    const res2 = await app.request("/api/v1/production/runs", {
      method: "POST",
      headers: { Authorization: `Bearer ${supervisorToken}`, "Content-Type": "application/json" },
      body: payload,
    });
    expect(res2.status).toBe(200);
    expect((await res2.json()).deduplicated).toBe(true);

    const stockRes = await app.request("/api/v1/inventory/stock", {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const stockList = (await stockRes.json()).data as Array<{ itemId: string; qtyOnHand: number }>;

    const rm = stockList.find((i) => i.itemId === rawItemId);
    const fg = stockList.find((i) => i.itemId === finishedItemId);

    expect(rm?.qtyOnHand).toBe(88);
    expect(fg?.qtyOnHand).toBe(95);
  });
});
