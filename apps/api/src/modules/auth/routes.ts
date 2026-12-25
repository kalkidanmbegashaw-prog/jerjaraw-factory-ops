import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { asc, eq } from "drizzle-orm";
import { SignJWT } from "jose";
import {
  CreateStaffSchema,
  LoginSchema,
  UpdateStaffStatusSchema,
} from "@factory-ops/shared/auth";
import { db } from "../../db";
import { users } from "../../db/schema";
import { requireAuth, requireRole, type AuthUser } from "../../middleware/auth";
import { hashPin, verifyPin } from "./crypto";

export const authRoutes = new Hono<{ Variables: { user: AuthUser } }>();

authRoutes.post("/login", zValidator("json", LoginSchema), async (c) => {
  const { phone, pin } = c.req.valid("json");

  const [user] = await db.select().from(users).where(eq(users.phone, phone));
  if (!user || !user.isActive || !verifyPin(pin, user.pinHash)) {
    return c.json({ error: "Invalid phone number or PIN" }, 401);
  }

  const secret = new TextEncoder().encode(process.env.AUTH_JWT_SECRET);
  const accessToken = await new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);

  return c.json({
    data: {
      accessToken,
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
      },
    },
  });
});

authRoutes.get("/me", requireAuth, async (c) => {
  const current = c.get("user");
  const [user] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      phone: users.phone,
      role: users.role,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.id, current.id));

  if (!user || !user.isActive) return c.json({ error: "Account disabled" }, 401);
  return c.json({ data: user });
});

authRoutes.get(
  "/staff",
  requireAuth,
  requireRole(["owner"]),
  async (c) => {
    const rows = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(asc(users.createdAt));

    return c.json({ data: rows });
  }
);

authRoutes.post(
  "/staff",
  requireAuth,
  requireRole(["owner"]),
  zValidator("json", CreateStaffSchema),
  async (c) => {
    const input = c.req.valid("json");

    const [created] = await db
      .insert(users)
      .values({
        fullName: input.fullName,
        phone: input.phone,
        role: input.role,
        pinHash: hashPin(input.pin),
      })
      .returning({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      });

    return c.json({ data: created }, 201);
  }
);

authRoutes.patch(
  "/staff/:id",
  requireAuth,
  requireRole(["owner"]),
  zValidator("json", UpdateStaffStatusSchema),
  async (c) => {
    const staffId = c.req.param("id");
    const { isActive } = c.req.valid("json");

    const [updated] = await db
      .update(users)
      .set({ isActive })
      .where(eq(users.id, staffId))
      .returning({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        role: users.role,
        isActive: users.isActive,
      });

    if (!updated) return c.json({ error: "Staff member not found" }, 404);
    return c.json({ data: updated });
  }
);
