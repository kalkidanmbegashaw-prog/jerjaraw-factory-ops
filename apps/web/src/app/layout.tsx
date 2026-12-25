import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "FactoryOps Admin — Jerjaraw Plastic Manufacturing",
  description: "Single-tenant factory operations dashboard",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 min-h-screen">
        <header className="bg-slate-900 text-white px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <Link href="/dashboard" className="font-bold tracking-tight">
            FactoryOps
          </Link>
          <nav className="flex flex-wrap gap-5 text-sm">
            <Link href="/dashboard" className="hover:text-slate-300">
              Daily Summary
            </Link>
            <Link href="/inventory" className="hover:text-slate-300">
              Inventory
            </Link>
            <Link href="/bom" className="hover:text-slate-300">
              BOM Recipes
            </Link>
            <Link href="/ledger" className="hover:text-slate-300">
              Party Ledger
            </Link>
            <Link href="/staff" className="hover:text-slate-300">
              Staff
            </Link>
            <Link href="/login" className="text-slate-400 hover:text-white">
              Login
            </Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
