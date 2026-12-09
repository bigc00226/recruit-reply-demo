import type { Metadata } from "next";
import { TryView } from "@/components/try/TryView";

export const metadata: Metadata = { title: "体験" };

export default function Page() {
  return <TryView />;
}
