import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardRedirectPage() {
  const staff = await getStaff();
  if (!staff) redirect("/admin/login");
  redirect(staff.role === "delivery" ? "/admin/delivery" : "/admin");
}

