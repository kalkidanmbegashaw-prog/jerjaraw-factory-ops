import { z } from "zod";

export const PartyTypeSchema = z.enum(["customer", "supplier", "both"]);

export const LedgerEntryTypeSchema = z.enum([
  "invoice",
  "purchase_bill",
  "payment_received",
  "payment_made",
]);

export const CreatePartySchema = z.object({
  name: z.string().trim().min(2).max(120),
  partyType: PartyTypeSchema,
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(250).optional(),
  creditLimit: z.number().nonnegative().default(0),
});

export const CreateLedgerEntrySchema = z.object({
  clientRequestId: z.string().uuid(),
  entryType: LedgerEntryTypeSchema,
  amount: z.number().positive("Amount must be greater than 0"),
  referenceNo: z.string().trim().max(60).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(300).optional(),
});

export type CreatePartyInput = z.infer<typeof CreatePartySchema>;
export type CreateLedgerEntryInput = z.infer<typeof CreateLedgerEntrySchema>;
