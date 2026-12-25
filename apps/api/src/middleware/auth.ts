import { createMiddleware } from "hono/factory";
import { jwtVerify } from "jose";
import type { UserRole } from "@factory-ops/shared/inventory";

export type AuthUser = { id: string; role: UserRole };

export const requireAuth = createMiddleware<{ Variables: { user: AuthUser } }>(
  async (c, next) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return c.json({ error: "Missing bearer token" }, 401);
    }

    try {
      const secret = new TextEncoder().encode(process.env.AUTH_JWT_SECRET);
      const { payload } = await jwtVerify(authHeader.slice(7), secret);
      c.set("user", {
        id: String(payload.sub),
        role: payload.role as UserRole,
      });
      await next();
    } catch {
      return c.json({ error: "Invalid or expired token" }, 401);
    }
  }
);

export const requireRole = (allowedRoles: UserRole[]) =>
  createMiddleware<{ Variables: { user: AuthUser } }>(async (c, next) => {
    const user = c.get("user");
    if (!allowedRoles.includes(user.role)) {
      return c.json({ error: "Insufficient permissions" }, 403);
    }
    await next();
  });
