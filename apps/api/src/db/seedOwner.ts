import "dotenv/config";
import { db } from "./index";
import { users } from "./schema";
import { hashPin } from "../modules/auth/crypto";

async function main() {
  const phone = process.env.OWNER_PHONE ?? "+251911000001";
  const pin = process.env.OWNER_PIN ?? "123456";

  await db
    .insert(users)
    .values({
      fullName: "Factory Owner",
      phone,
      role: "owner",
      pinHash: hashPin(pin),
    })
    .onConflictDoNothing();

  console.log(`Owner ready -> Phone: ${phone} | PIN: ${pin}`);
  process.exit(0);
}

main();
