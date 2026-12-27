import { requirePageUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageUser();

  return (
    <AppShell
      user={{
        name: user.name,
        email: user.email,
        timezone: user.timezone,
      }}
    >
      {children}
    </AppShell>
  );
}
