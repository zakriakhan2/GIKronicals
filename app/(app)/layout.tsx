import { requireUser } from "@/lib/auth";
import AppNav from "@/components/AppNav";
import CommandDrawer from "@/components/CommandDrawer";
import type { Role } from "@/lib/constants";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const subtitle = user.role === "SOCIETY" ? "Society account" : user.email;

  return (
    <div className="min-h-screen lg:flex">
      <AppNav role={user.role as Role} name={user.name} subtitle={subtitle} />
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
      <CommandDrawer role={user.role as Role} />
    </div>
  );
}
