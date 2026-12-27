import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AuthCard } from "@/components/auth-card";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getSessionUser({ rotate: false });
  if (user) redirect("/dashboard");
  return <AuthCard mode="register" />;
}
