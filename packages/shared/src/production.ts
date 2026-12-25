import { z } from "zod";

export const BomLineInputSchema = z.object({
  rawItemId: z.string().uuid(),
  requiredQty: z.number().positive("Required quantity must be greater than 0"),
});

export const CreateBomSchema = z.object({
  finishedItemId: z.string().uuid(),
  batchOutputQty: z.number().positive("Batch output must be greater than 0"),
  lines: z.array(BomLineInputSchema).min(1, "A BOM needs at least one raw material"),
});

export const MaterialOverrideSchema = z.object({
  rawItemId: z.string().uuid(),
  actualConsumedQty: z.number().nonnegative(),
});

export const CreateProductionRunSchema = z.object({
  clientRequestId: z.string().uuid(),
  bomId: z.string().uuid(),
  shiftName: z.string().trim().min(1).max(60),
  targetQty: z.number().positive(),
  actualGoodQty: z.number().nonnegative(),
  scrapQty: z.number().nonnegative().default(0),
  machineOrLine: z.string().trim().max(80).optional(),
  notes: z.string().max(400).optional(),
  runDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  materialOverrides: z.array(MaterialOverrideSchema).optional(),
});

export type CreateBomInput = z.infer<typeof CreateBomSchema>;
export type CreateProductionRunInput = z.infer<typeof CreateProductionRunSchema>;
