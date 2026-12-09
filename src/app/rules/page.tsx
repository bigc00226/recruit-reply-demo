import type { Metadata } from "next";
import { RulesView } from "@/components/rules/RulesView";

export const metadata: Metadata = { title: "設定" };

export default function Page() {
  return <RulesView />;
}
