import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { AgentHub } from "@/components/AgentHub";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between border-r border-navy-700 bg-navy-900/70 p-12 lg:flex">
        <Logo size={36} />
        <div>
          <AgentHub className="mx-auto w-full max-w-md" />
          <h2 className="mt-8 max-w-md text-3xl font-semibold leading-tight">
            Events, outings and spending, kept together for GIKI students.
          </h2>
          <p className="mt-3 max-w-md text-slate-400">
            One coordinating agent hands your questions to the right specialist, so you stop juggling WhatsApp groups and notebooks.
          </p>
        </div>
        <p className="text-sm text-slate-500">Ghulam Ishaq Khan Institute, Topi</p>
      </section>
      <main className="flex flex-col items-center justify-center px-6 py-12">
        <div className="mb-8 lg:hidden"><Logo size={36} /></div>
        {children}
      </main>
    </div>
  );
}
