import type { Metadata } from "next";
import { JobAdsView } from "@/components/jobads/JobAdsView";

export const metadata: Metadata = { title: "求人原稿の作成" };

export default function Page() {
  return <JobAdsView />;
}
