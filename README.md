# FactoryOps — Windows Quickstart

Single-tenant factory operations platform (Inventory, BOM & Production Floor, Party Ledger, Daily Digest) built with Node.js + Hono, PostgreSQL + Drizzle, Next.js, and Expo React Native (iOS & Android).

## 1. Prerequisites on Windows
- **Node.js 22 LTS**: https://nodejs.org
- **pnpm**: Enabled automatically by `setup.ps1` via `corepack enable`
- **Database** (choose one):
  - **Option A (Local):** Docker Desktop for Windows (runs `postgres:16-alpine` via `docker-compose.yml`)
  - **Option B (Cloud, no Docker needed):** Free PostgreSQL database on [Supabase](https://supabase.com) or [Neon](https://neon.tech) — paste the connection string into `apps/api/.env`.

## 2. One-Command Setup (PowerShell)
Unzip `factory-ops.zip`, open PowerShell inside `factory-ops`, and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

If you use Supabase/Neon instead of Docker, edit `apps\api\.env` with your `DATABASE_URL`, then run:
```powershell
pnpm db:push
pnpm db:seed
```

Default seeded Owner login:
- **Phone:** `+251911000001`
- **PIN:** `123456` (change before production!)

## 3. Run the Stack (3 PowerShell Terminals)
1. **Backend API (`http://localhost:4000`):**
   ```powershell
   pnpm dev:api
   ```
2. **Web Admin Dashboard (`http://localhost:3000`):**
   ```powershell
   pnpm dev:web
   ```
3. **Mobile App (iOS & Android via Expo Go):**
   - Run `ipconfig` in PowerShell, find your Wi-Fi IPv4 address (e.g. `192.168.1.50`), and update `EXPO_PUBLIC_API_URL` in `apps\mobile\.env`.
   - Start Expo:
     ```powershell
     pnpm dev:mobile
     ```
   - Scan the QR code with **Expo Go** on Android or iOS.

## 4. Run Automated Tests
```powershell
pnpm test
```

## 5. Build Installable Mobile Apps (iOS & Android)
- **Android internal APK (free Expo account):**
  ```powershell
  cd apps\mobile
  npx eas build --platform android --profile preview
  ```
- **iOS + Android store / TestFlight builds:**
  ```powershell
  cd apps\mobile
  npx eas build --platform all --profile production --auto-submit
  ```
