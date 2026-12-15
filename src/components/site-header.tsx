"use client"

import { cn } from "cn"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { AccountStatus } from "@/components/account-status"
import { BackendStatus } from "@/components/backend-status"

const NAV = [
  { href: "/", label: "New scrape" },
  { href: "/jobs", label: "Jobs" },
]

export function SiteHeader() {
  const pathname = usePathname()
  return (
    <header className="border-b bg-background/95">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-4">
        <Link href="/" className="font-semibold">
          TikTok Scraper
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "transition-colors hover:text-foreground",
                  active ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <AccountStatus />
          <BackendStatus />
        </div>
      </div>
    </header>
  )
}
