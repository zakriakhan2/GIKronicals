import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-5xl font-semibold text-brand">404</p>
      <h1 className="mt-3 text-2xl font-semibold">We couldn't find that page</h1>
      <p className="mt-2 text-slate-400">The link may be old, or the event may have been removed.</p>
      <Link href="/dashboard" className="btn-primary mt-6">Go to the dashboard</Link>
    </main>
  );
}
