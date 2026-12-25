import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "./index";
import {
  users,
  items,
  stockMovements,
  bomHeaders,
  bomLines,
  productionRuns,
  parties,
  partyLedgerEntries,
} from "./schema";
import { hashPin } from "../modules/auth/crypto";

async function main() {
  console.log("Seeding Jerjaraw Plastic Manufacturing PLC sample data...");

  // 1. Staff accounts (Owner + Floor/Office roles)
  const staffSeed = [
    { fullName: "Factory Owner", phone: "+251911000001", role: "owner" as const },
    { fullName: "Dawit Bekele (Supervisor)", phone: "+251911000002", role: "supervisor" as const },
    { fullName: "Hanna Tesfaye (Storekeeper)", phone: "+251911000003", role: "storekeeper" as const },
    { fullName: "Yonas Girma (Accountant)", phone: "+251911000004", role: "accountant" as const },
  ];

  for (const s of staffSeed) {
    await db
      .insert(users)
      .values({ ...s, pinHash: hashPin("123456") })
      .onConflictDoNothing({ target: users.phone });
  }

  const allUsers = await db.select().from(users);
  const owner = allUsers.find((u) => u.phone === "+251911000001")!;
  const supervisor = allUsers.find((u) => u.phone === "+251911000002") ?? owner;
  const storekeeper = allUsers.find((u) => u.phone === "+251911000003") ?? owner;
  const accountant = allUsers.find((u) => u.phone === "+251911000004") ?? owner;

  // 2. Item Master (Raw Materials, Packaging, Finished Goods)
  const itemSeed = [
    // Raw Materials
    { sku: "RM-PP-VIRGIN", name: "Virgin PP Homopolymer Resin", itemType: "raw_material" as const, unit: "kg", reorderLevel: "500", standardCost: "240.00" },
    { sku: "RM-PP-REGRIND", name: "Clean Regrind PP/HDPE Granules", itemType: "raw_material" as const, unit: "kg", reorderLevel: "400", standardCost: "140.00" },
    { sku: "RM-HDPE-CAP", name: "HDPE Injection Resin (Screw Caps)", itemType: "raw_material" as const, unit: "kg", reorderLevel: "300", standardCost: "255.00" },
    { sku: "RM-LDPE-PIP", name: "LDPE Medical Resin (Pipettes)", itemType: "raw_material" as const, unit: "kg", reorderLevel: "250", standardCost: "265.00" },
    { sku: "RM-MB-COLOR", name: "Red/Blue Masterbatch Colorant", itemType: "raw_material" as const, unit: "kg", reorderLevel: "50", standardCost: "480.00" },
    // Packaging
    { sku: "PKG-BAG-100", name: "Heavy-Duty Poly Bag + Label (100-pc)", itemType: "packaging" as const, unit: "pcs", reorderLevel: "1000", standardCost: "15.00" },
    { sku: "PKG-CTN-MED", name: "Medical Carton Box (500 pcs/ctn)", itemType: "packaging" as const, unit: "pcs", reorderLevel: "200", standardCost: "95.00" },
    // Finished Goods
    { sku: "FG-CLIP-100", name: "Tile Leveling Clips (100 pcs/Bag)", itemType: "finished_good" as const, unit: "bags", reorderLevel: "100", standardCost: "141.43" },
    { sku: "FG-WEDGE-100", name: "Tile Leveling Wedges (100 pcs/Bag)", itemType: "finished_good" as const, unit: "bags", reorderLevel: "80", standardCost: "163.01" },
    { sku: "FG-URINE-60", name: "Urine Specimen Cup 60ml w/ Cap", itemType: "finished_good" as const, unit: "pcs", reorderLevel: "5000", standardCost: "4.50" },
    { sku: "FG-STOOL-60", name: "Stool Specimen Cup 60ml w/ Cap", itemType: "finished_good" as const, unit: "pcs", reorderLevel: "5000", standardCost: "4.80" },
    { sku: "FG-PIPETTE-3ML", name: "Plastic Pasteur Pipette 3ml", itemType: "finished_good" as const, unit: "pcs", reorderLevel: "10000", standardCost: "1.85" },
  ];

  for (const item of itemSeed) {
    await db
      .insert(items)
      .values(item)
      .onConflictDoNothing({ target: items.sku });
  }

  const allItems = await db.select().from(items);
  const itemBySku = new Map(allItems.map((i) => [i.sku, i]));

  // 3. Opening Stock Movements (deterministic UUIDs for idempotency)
  const openingStock = [
    { reqId: "11111111-1111-4111-8111-000000000001", sku: "RM-PP-VIRGIN", qty: "2400", cost: "240.00", notes: "Opening stock - Virgin PP (25kg bags x 96)" },
    { reqId: "11111111-1111-4111-8111-000000000002", sku: "RM-PP-REGRIND", qty: "1500", cost: "140.00", notes: "Opening stock - Clean PP/HDPE regrind" },
    { reqId: "11111111-1111-4111-8111-000000000003", sku: "RM-HDPE-CAP", qty: "850", cost: "255.00", notes: "Opening stock - HDPE cap grade" },
    { reqId: "11111111-1111-4111-8111-000000000004", sku: "RM-LDPE-PIP", qty: "600", cost: "265.00", notes: "Opening stock - LDPE medical grade" },
    { reqId: "11111111-1111-4111-8111-000000000005", sku: "RM-MB-COLOR", qty: "32", cost: "480.00", notes: "Opening stock - LOW STOCK alert test (< 50 kg)" },
    { reqId: "11111111-1111-4111-8111-000000000006", sku: "PKG-BAG-100", qty: "4500", cost: "15.00", notes: "Opening stock - Printed 100-pc poly bags" },
    { reqId: "11111111-1111-4111-8111-000000000007", sku: "PKG-CTN-MED", qty: "160", cost: "95.00", notes: "Opening stock - LOW STOCK alert test (< 200 pcs)" },
    { reqId: "11111111-1111-4111-8111-000000000008", sku: "FG-CLIP-100", qty: "420", cost: "141.43", notes: "Opening finished goods - Tile Clips" },
    { reqId: "11111111-1111-4111-8111-000000000009", sku: "FG-WEDGE-100", qty: "210", cost: "163.01", notes: "Opening finished goods - Tile Wedges" },
    { reqId: "11111111-1111-4111-8111-000000000010", sku: "FG-URINE-60", qty: "18000", cost: "4.50", notes: "Opening finished goods - Urine Cups 60ml" },
    { reqId: "11111111-1111-4111-8111-000000000011", sku: "FG-STOOL-60", qty: "12500", cost: "4.80", notes: "Opening finished goods - Stool Cups 60ml" },
    { reqId: "11111111-1111-4111-8111-000000000012", sku: "FG-PIPETTE-3ML", qty: "35000", cost: "1.85", notes: "Opening finished goods - Pasteur Pipettes" },
  ];

  for (const m of openingStock) {
    const item = itemBySku.get(m.sku)!;
    await db
      .insert(stockMovements)
      .values({
        clientRequestId: m.reqId,
        itemId: item.id,
        movementType: "purchase_in",
        quantity: m.qty,
        unitCost: m.cost,
        notes: m.notes,
        createdBy: storekeeper.id,
      })
      .onConflictDoNothing({ target: stockMovements.clientRequestId });
  }

  // 4. BOM Recipes (Jerjaraw Plastic Manufacturing)
  const bomRecipes = [
    {
      finishedSku: "FG-CLIP-100",
      batchOutputQty: "100", // 100 bags (10,000 clips)
      lines: [
        { rawSku: "RM-PP-VIRGIN", requiredQty: "46.4" }, // 0.464 kg/bag incl. 3% runner/scrap
        { rawSku: "PKG-BAG-100", requiredQty: "100" },
      ],
    },
    {
      finishedSku: "FG-WEDGE-100",
      batchOutputQty: "100", // 100 bags (10,000 wedges)
      lines: [
        { rawSku: "RM-PP-REGRIND", requiredQty: "92.7" }, // 0.927 kg/bag incl. 3% runner/scrap
        { rawSku: "RM-MB-COLOR", requiredQty: "1.5" },
        { rawSku: "PKG-BAG-100", requiredQty: "100" },
      ],
    },
    {
      finishedSku: "FG-URINE-60",
      batchOutputQty: "1000", // 1,000 cups + caps
      lines: [
        { rawSku: "RM-PP-VIRGIN", requiredQty: "9.5" },
        { rawSku: "RM-HDPE-CAP", requiredQty: "3.2" },
        { rawSku: "RM-MB-COLOR", requiredQty: "0.15" },
        { rawSku: "PKG-CTN-MED", requiredQty: "2" },
      ],
    },
    {
      finishedSku: "FG-STOOL-60",
      batchOutputQty: "1000", // 1,000 cups + spoon caps
      lines: [
        { rawSku: "RM-PP-VIRGIN", requiredQty: "10.2" },
        { rawSku: "RM-HDPE-CAP", requiredQty: "3.2" },
        { rawSku: "RM-MB-COLOR", requiredQty: "0.15" },
        { rawSku: "PKG-CTN-MED", requiredQty: "2" },
      ],
    },
    {
      finishedSku: "FG-PIPETTE-3ML",
      batchOutputQty: "1000", // 1,000 pipettes
      lines: [
        { rawSku: "RM-LDPE-PIP", requiredQty: "1.6" },
        { rawSku: "PKG-CTN-MED", requiredQty: "2" },
      ],
    },
  ];

  const bomByFinishedSku = new Map<string, string>();
  const existingBoms = await db.select().from(bomHeaders);

  for (const recipe of bomRecipes) {
    const fg = itemBySku.get(recipe.finishedSku)!;
    const found = existingBoms.find((b) => b.finishedItemId === fg.id && b.isActive);
    if (found) {
      bomByFinishedSku.set(recipe.finishedSku, found.id);
      continue;
    }
    const [header] = await db
      .insert(bomHeaders)
      .values({ finishedItemId: fg.id, batchOutputQty: recipe.batchOutputQty })
      .returning();

    await db.insert(bomLines).values(
      recipe.lines.map((l) => ({
        bomId: header.id,
        rawItemId: itemBySku.get(l.rawSku)!.id,
        requiredQty: l.requiredQty,
      }))
    );
    bomByFinishedSku.set(recipe.finishedSku, header.id);
  }

  // 5. Today's Sample Production Runs (so Daily Summary has live shift data)
  const today = new Date().toISOString().slice(0, 10);
  const sampleRuns = [
    {
      reqId: "22222222-2222-4222-8222-000000000001",
      finishedSku: "FG-CLIP-100",
      shiftName: "Day Shift",
      machineOrLine: "Press #1 (300T - 16 Cav)",
      targetQty: 180,
      actualGoodQty: 175,
      scrapQty: 5,
      notes: "25s cycle time, steady melt temp",
    },
    {
      reqId: "22222222-2222-4222-8222-000000000002",
      finishedSku: "FG-URINE-60",
      shiftName: "Day Shift",
      machineOrLine: "Press #2 (250T - Medical)",
      targetQty: 8000,
      actualGoodQty: 7850,
      scrapQty: 150,
      notes: "Thin-wall cup + screw cap run",
    },
  ];

  for (const r of sampleRuns) {
    const existing = await db
      .select()
      .from(productionRuns)
      .where(eq(productionRuns.clientRequestId, r.reqId));
    if (existing.length > 0) continue;

    const bomId = bomByFinishedSku.get(r.finishedSku)!;
    const [bom] = await db.select().from(bomHeaders).where(eq(bomHeaders.id, bomId));
    const lines = await db.select().from(bomLines).where(eq(bomLines.bomId, bomId));

    await db.transaction(async (tx) => {
      const [run] = await tx
        .insert(productionRuns)
        .values({
          clientRequestId: r.reqId,
          bomId,
          shiftName: r.shiftName,
          machineOrLine: r.machineOrLine,
          targetQty: String(r.targetQty),
          actualGoodQty: String(r.actualGoodQty),
          scrapQty: String(r.scrapQty),
          notes: r.notes,
          loggedBy: supervisor.id,
          runDate: today,
        })
        .returning();

      const multiplier = (r.actualGoodQty + r.scrapQty) / Number(bom.batchOutputQty);
      const movements = lines.map((line) => ({
        itemId: line.rawItemId,
        movementType: "production_consume" as const,
        quantity: String(-Number((Number(line.requiredQty) * multiplier).toFixed(3))),
        referenceId: run.id,
        notes: `Consumed in ${r.shiftName} (${r.machineOrLine})`,
        createdBy: supervisor.id,
      }));

      movements.push({
        itemId: bom.finishedItemId,
        movementType: "production_output" as const,
        quantity: String(r.actualGoodQty),
        referenceId: run.id,
        notes: `Output from ${r.shiftName}`,
        createdBy: supervisor.id,
      });

      await tx.insert(stockMovements).values(movements);
    });
  }

  // 6. Suppliers & Customers + Party Ledger Entries
  const partySeed = [
    { name: "Addis Polymer Trading PLC", partyType: "supplier" as const, phone: "+251114420100", address: "Akaki Kality, Addis Ababa", creditLimit: "1500000" },
    { name: "Kality Packaging & Masterbatch Co.", partyType: "supplier" as const, phone: "+251114390220", address: "Kality Industrial Zone", creditLimit: "500000" },
    { name: "EPSS Medical Supplies", partyType: "customer" as const, phone: "+251112751770", address: "Addis Ketema, Addis Ababa", creditLimit: "2000000" },
    { name: "Merkato Ceramic & Tile Wholesalers", partyType: "customer" as const, phone: "+251911223344", address: "Merkato, Addis Ababa", creditLimit: "800000" },
    { name: "St. Paul Hospital Lab Supplies", partyType: "customer" as const, phone: "+251112750125", address: "Gulele, Addis Ababa", creditLimit: "600000" },
  ];

  const existingParties = await db.select().from(parties);
  for (const p of partySeed) {
    if (!existingParties.some((ep) => ep.name === p.name)) {
      await db.insert(parties).values(p);
    }
  }

  const allParties = await db.select().from(parties);
  const partyByName = new Map(allParties.map((p) => [p.name, p]));

  // Ledger Sign Convention: invoice (+) / payment_received (-) / purchase_bill (-) / payment_made (+)
  const ledgerSeed = [
    { reqId: "33333333-3333-4333-8333-000000000001", party: "Addis Polymer Trading PLC", type: "purchase_bill" as const, amount: "-576000.00", ref: "PB-2026-011", notes: "2,400 kg Virgin PP Homopolymer" },
    { reqId: "33333333-3333-4333-8333-000000000002", party: "Addis Polymer Trading PLC", type: "payment_made" as const, amount: "300000.00", ref: "CBE-TRF-8812", notes: "Partial bank transfer" },
    { reqId: "33333333-3333-4333-8333-000000000003", party: "Kality Packaging & Masterbatch Co.", type: "purchase_bill" as const, amount: "-82500.00", ref: "PB-2026-014", notes: "Poly bags + Red/Blue masterbatch" },
    { reqId: "33333333-3333-4333-8333-000000000004", party: "EPSS Medical Supplies", type: "invoice" as const, amount: "145000.00", ref: "INV-2026-101", notes: "20,000 Urine & Stool Specimen Cups" },
    { reqId: "33333333-3333-4333-8333-000000000005", party: "EPSS Medical Supplies", type: "payment_received" as const, amount: "-95000.00", ref: "RCPT-2026-044", notes: "Bank transfer received" },
    { reqId: "33333333-3333-4333-8333-000000000006", party: "Merkato Ceramic & Tile Wholesalers", type: "invoice" as const, amount: "110000.00", ref: "INV-2026-102", notes: "300 bags Tile Clips + 115 bags Wedges" },
    { reqId: "33333333-3333-4333-8333-000000000007", party: "St. Paul Hospital Lab Supplies", type: "invoice" as const, amount: "64750.00", ref: "INV-2026-103", notes: "35,000 Pasteur Pipettes 3ml" },
  ];

  for (const e of ledgerSeed) {
    const party = partyByName.get(e.party)!;
    await db
      .insert(partyLedgerEntries)
      .values({
        clientRequestId: e.reqId,
        partyId: party.id,
        entryType: e.type,
        amount: e.amount,
        referenceNo: e.ref,
        notes: e.notes,
        createdBy: accountant.id,
        entryDate: today,
      })
      .onConflictDoNothing({ target: partyLedgerEntries.clientRequestId });
  }

  console.log("Done! Jerjaraw Plastic Manufacturing PLC sample data is loaded.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
