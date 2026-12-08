import type { Metadata } from "next";
import { RulesView } from "@/components/rules/RulesView";

export const metadata: Metadata = { title: "自動化のルール" };

export default function Page() {
  return <RulesView />;
}
