import type { Metadata } from "next";
import { CalendarView } from "@/components/calendar/CalendarView";

export const metadata: Metadata = { title: "面談カレンダー" };

export default function Page() {
  return <CalendarView />;
}
