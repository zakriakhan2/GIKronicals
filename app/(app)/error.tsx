"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center" role="alert">
      <h1 className="text-xl font-semibold">This page couldn't load</h1>
      <p className="mt-2 text-sm text-slate-400">Something went wrong while loading this section. The rest of the app still works.</p>
      <div className="mt-6 flex justify-center gap-3">
        <button type="button" onClick={reset} className="btn-primary">Try again</button>
        <Link href="/dashboard" className="btn-ghost">Back to dashboard</Link>
      </div>
    </div>
  );
}
