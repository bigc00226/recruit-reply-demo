import type { Metadata } from "next";
import { ApplicantsView } from "@/components/applicants/ApplicantsView";

export const metadata: Metadata = { title: "求職者・対応履歴" };

export default function Page() {
  return <ApplicantsView />;
}
