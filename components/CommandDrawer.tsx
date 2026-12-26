"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import HubChat from "./HubChat";
import { Icon } from "./Icon";
import type { Role } from "@/lib/constants";

/** Floating launcher plus slide-in panel. Lives in the app layout, so the conversation survives page changes. */
export default function CommandDrawer({ role }: { role: Role }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); launcher.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (pathname === "/hub") return null;

  return (
    <>
      {!open && (
        <button ref={launcher} type="button" onClick={() => setOpen(true)}
          className="btn-primary fixed bottom-4 right-4 z-40 gap-2 rounded-full px-5 py-3 shadow-lg shadow-black/40">
          <Icon name="spark" size={18} /> Ask Gikronicles
        </button>
      )}
      <div className={open ? "" : "hidden"}>
        <div className="fixed inset-0 z-40 bg-black/50" onClick={() => setOpen(false)} aria-hidden="true" />
        <aside role="dialog" aria-label="Gikronicles command hub"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-navy-600 bg-navy-900 p-5 shadow-2xl">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold"><Icon name="spark" size={18} className="text-brand-light" /> Command hub</h2>
            <button type="button" onClick={() => { setOpen(false); launcher.current?.focus(); }} className="rounded-lg p-2 text-slate-300 hover:bg-navy-800" aria-label="Close command hub">
              <Icon name="close" />
            </button>
          </div>
          <div className="min-h-0 flex-1"><HubChat role={role} variant="drawer" /></div>
        </aside>
      </div>
    </>
  );
}
