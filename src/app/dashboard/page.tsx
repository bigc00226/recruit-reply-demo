import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/DashboardView";

export const metadata: Metadata = { title: "管理画面・KPI" };

export default function Page() {
  return <DashboardView />;
}
