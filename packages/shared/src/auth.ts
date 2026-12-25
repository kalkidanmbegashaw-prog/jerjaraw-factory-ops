import { z } from "zod";
import { UserRoleSchema } from "./inventory";

export const LoginSchema = z.object({
  phone: z.string().trim().min(7).max(20),
  pin: z.string().trim().min(4).max(32),
});

export const CreateStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(20),
  role: UserRoleSchema,
  pin: z.string().trim().min(4).max(32),
});

export const UpdateStaffStatusSchema = z.object({
  isActive: z.boolean(),
});

export type LoginInput = z.infer<typeof LoginSchema>;
export type CreateStaffInput = z.infer<typeof CreateStaffSchema>;
