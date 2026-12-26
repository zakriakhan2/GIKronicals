"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";
import { Icon, type IconName } from "./Icon";
import { logoutAction } from "@/app/actions/auth";
import type { Role } from "@/lib/constants";

/** Highest build stage that is live. Items from later stages show as upcoming. */
const CURRENT_STAGE = 5;

type Item = { href: string; label: string; icon: IconName; roles: Role[]; stage: number };

const ITEMS: Item[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", roles: ["STUDENT", "SOCIETY"], stage: 1 },
  { href: "/events", label: "Events calendar", icon: "calendar", roles: ["STUDENT", "SOCIETY"], stage: 2 },
  { href: "/portal", label: "Society portal", icon: "edit", roles: ["SOCIETY"], stage: 2 },
  { href: "/expenses", label: "Expenses", icon: "wallet", roles: ["STUDENT"], stage: 3 },
  { href: "/planner", label: "Trip & Dine", icon: "pin", roles: ["STUDENT"], stage: 4 },
  { href: "/hub", label: "AI Command Hub", icon: "spark", roles: ["STUDENT", "SOCIETY"], stage: 5 },
  { href: "/knowledge", label: "Knowledge (RAG)", icon: "book", roles: ["STUDENT", "SOCIETY"], stage: 5 },
  { href: "/skills", label: "Skills", icon: "wand", roles: ["STUDENT", "SOCIETY"], stage: 5 },
  { href: "/mcp", label: "MCP tools", icon: "plug", roles: ["STUDENT", "SOCIETY"], stage: 5 },
];

export default function AppNav({ role, name, subtitle }: { role: Role; name: string; subtitle: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = ITEMS.filter((i) => i.roles.includes(role));

  const links = (
    <nav aria-label="Main" className="space-y-1">
      {items.map((item) => {
        const live = item.stage <= CURRENT_STAGE;
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const base = "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium";
        if (!live) {
          return (
            <div key={item.href} aria-disabled="true" className={`${base} cursor-not-allowed text-slate-500`}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
              <span className="ml-auto text-xs">Stage {item.stage}</span>
            </div>
          );
        }
        return (
          <Link key={item.href} href={item.href} onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={`${base} ${active ? "bg-brand/15 text-brand-light" : "text-slate-300 hover:bg-navy-800 hover:text-white"}`}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  const account = (
    <div className="border-t border-navy-700 pt-4">
      <p className="truncate text-sm font-medium text-white">{name}</p>
      <p className="mb-3 truncate text-xs text-slate-400">{subtitle}</p>
      <form action={logoutAction}>
        <button type="submit" className="btn-ghost w-full">Sign out</button>
      </form>
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-navy-700 bg-navy-900/95 px-4 py-3 backdrop-blur lg:hidden">
        <Logo size={28} />
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"} className="rounded-lg p-2 text-slate-200 hover:bg-navy-800">
          <Icon name={open ? "close" : "menu"} />
        </button>
      </header>
      {open && (
        <div id="mobile-menu" className="space-y-4 border-b border-navy-700 bg-navy-900 p-4 lg:hidden">
          {links}
          {account}
        </div>
      )}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between border-r border-navy-700 bg-navy-900 p-5 lg:flex">
        <div className="space-y-8">
          <Logo />
          {links}
        </div>
        {account}
      </aside>
    </>
  );
}
