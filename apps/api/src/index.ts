import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { authRoutes } from "./modules/auth/routes";
import { inventoryRoutes } from "./modules/inventory/routes";
import { productionRoutes } from "./modules/production/routes";
import { partyRoutes } from "./modules/parties/routes";
import { reportRoutes } from "./modules/reports/routes";

const app = new Hono();

app.use("/api/*", cors());
app.get("/health", (c) => c.json({ status: "ok" }));

app.route("/api/v1/auth", authRoutes);
app.route("/api/v1/inventory", inventoryRoutes);
app.route("/api/v1/production", productionRoutes);
app.route("/api/v1/parties", partyRoutes);
app.route("/api/v1/reports", reportRoutes);

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? 4000);
  serve({ fetch: app.fetch, port }, () => {
    console.log(`FactoryOps API running on http://localhost:${port}`);
  });
}

export default app;
