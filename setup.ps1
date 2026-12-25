# FactoryOps Windows Setup Script
# Run in PowerShell from the factory-ops folder:
#   powershell -ExecutionPolicy Bypass -File .\setup.ps1

$ErrorActionPreference = "Stop"

Write-Host "=== FactoryOps Windows Setup ===" -ForegroundColor Cyan

# 1. Check Node.js & pnpm
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js is not installed. Install Node.js 22 LTS from https://nodejs.org and re-run."
}
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    Write-Host "Enabling pnpm via corepack..." -ForegroundColor Yellow
    corepack enable
    corepack prepare pnpm@9.15.0 --activate
}

# 2. Copy .env.example files if .env does not exist
$envTargets = @(
    @{ src = "apps\api\.env.example"; dst = "apps\api\.env" },
    @{ src = "apps\web\.env.example"; dst = "apps\web\.env.local" },
    @{ src = "apps\mobile\.env.example"; dst = "apps\mobile\.env" }
)

foreach ($t in $envTargets) {
    if (-not (Test-Path $t.dst)) {
        Copy-Item $t.src $t.dst
        Write-Host "Created $($t.dst)" -ForegroundColor Green
    } else {
        Write-Host "Skipped $($t.dst) (already exists)" -ForegroundColor DarkGray
    }
}

# 3. Install workspace dependencies
Write-Host "Installing dependencies with pnpm..." -ForegroundColor Cyan
pnpm install

# 4. Start local PostgreSQL if Docker is available
if (Get-Command docker -ErrorAction SilentlyContinue) {
    Write-Host "Docker detected. Starting PostgreSQL container..." -ForegroundColor Cyan
    docker compose up -d
    Start-Sleep -Seconds 3
    Write-Host "Pushing Drizzle schema to PostgreSQL..." -ForegroundColor Cyan
    pnpm db:push
    Write-Host "Seeding initial Owner account (+251911000001 / PIN: 123456)..." -ForegroundColor Cyan
    pnpm db:seed
} else {
    Write-Host ""
    Write-Host "Docker not detected. If using Supabase or Neon:" -ForegroundColor Yellow
    Write-Host "  1. Paste your DATABASE_URL into apps\api\.env"
    Write-Host "  2. Run: pnpm db:push"
    Write-Host "  3. Run: pnpm db:seed"
}

Write-Host ""
Write-Host "=== Setup Complete! ===" -ForegroundColor Green
Write-Host "Open 3 PowerShell terminals to run the stack:"
Write-Host "  Terminal 1 (API):    pnpm dev:api"
Write-Host "  Terminal 2 (Web):    pnpm dev:web"
Write-Host "  Terminal 3 (Mobile): pnpm dev:mobile"
Write-Host ""
Write-Host "Tip for physical phones: Run 'ipconfig' and put your Wi-Fi IPv4 into apps\mobile\.env" -ForegroundColor DarkCyan
