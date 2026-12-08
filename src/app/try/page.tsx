import type { Metadata } from "next";
import { TryView } from "@/components/try/TryView";

export const metadata: Metadata = { title: "返信を試す" };

export default function Page() {
  return <TryView />;
}
