"use client";

import { useEffect } from "react";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 max-w-md text-slate-400">The page hit an unexpected problem. Your data is safe. Try again, and if it keeps happening, restart the app.</p>
      <button type="button" onClick={reset} className="btn-primary mt-6">Try again</button>
    </main>
  );
}
