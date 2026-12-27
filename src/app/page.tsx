import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const user = await getSessionUser({ rotate: false });
  if (user) {
    redirect("/dashboard");
  }
  redirect("/login");
}
