import { z } from "zod";

export const UserRoleSchema = z.enum([
  "owner",
  "accountant",
  "supervisor",
  "storekeeper",
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const ItemTypeSchema = z.enum([
  "raw_material",
  "packaging",
  "finished_good",
]);

export const MovementTypeSchema = z.enum([
  "purchase_in",
  "production_consume",
  "production_output",
  "sale_out",
  "scrap_waste",
  "manual_adjustment",
]);

export const CreateItemSchema = z.object({
  sku: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(120),
  itemType: ItemTypeSchema,
  unit: z.string().trim().min(1).max(20),
  reorderLevel: z.number().nonnegative().default(0),
  standardCost: z.number().nonnegative().default(0),
});

export const CreateMovementSchema = z.object({
  clientRequestId: z.string().uuid(),
  itemId: z.string().uuid(),
  movementType: MovementTypeSchema,
  quantity: z.number().refine((val) => val !== 0, "Quantity cannot be zero"),
  unitCost: z.number().nonnegative().optional(),
  notes: z.string().max(300).optional(),
});

export type CreateItemInput = z.infer<typeof CreateItemSchema>;
export type CreateMovementInput = z.infer<typeof CreateMovementSchema>;
