import type { Metadata } from "next";
import { ApplicantsView } from "@/components/applicants/ApplicantsView";

export const metadata: Metadata = { title: "応募者・対応履歴" };

export default function Page() {
  return <ApplicantsView />;
}
