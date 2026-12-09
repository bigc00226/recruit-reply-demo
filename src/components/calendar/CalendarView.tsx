"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { OPEN_FROM, OPEN_TO, STAFF, STAFF_IDS, staffBusy, staffWorks } from "@/lib/data";
import { freeStaff } from "@/lib/engine";
import { useDemoState } from "@/lib/store";
import { addDays, dateOf, dayShort, mondayOf, slotKey, slotStart, weekday } from "@/lib/time";
import type { StaffId } from "@/lib/types";
import { Button, Card, Note, PageHeader, cx } from "@/components/ui";

const HOURS = Array.from({ length: OPEN_TO - OPEN_FROM + 1 }, (_, i) => OPEN_FROM + i);

export function CalendarView() {
  const s = useDemoState();
  const [week, setWeek] = useState(0);
  const monday = addDays(mondayOf(dateOf(s.clock)), week * 7);
  const days = Array.from({ length: 6 }, (_, i) => addDays(monday, i));
  const active = s.bookings.filter((b) => b.status === "booked" || b.status === "hold" || b.status === "done");
  const name = (id: string) => s.applicants.find((a) => a.id === id)?.name ?? "応募者";

  const staffState = (st: StaffId, date: string, hour: number): "off" | "busy" | "booked" | "free" | "blocked" => {
    if (!staffWorks(st, weekday(date), hour)) return "off";
    if (active.some((b) => b.staff === st && b.slot.date === date && b.slot.hour === hour)) return "booked";
    if (s.extraBusy.includes(slotKey({ date, hour }))) return "blocked";
    if (staffBusy(st, date, hour)) return "busy";
    return "free";
  };

  const load = STAFF_IDS.map((st) => ({ st, n: s.bookings.filter((b) => b.staff === st && (b.status === "booked" || b.status === "hold") && b.slot.date >= dateOf(s.clock)).length }));

  return (
    <div>
      <PageHeader
        eyebrow="日程調整"
        title="面談カレンダー"
        description="担当者3名の予定から、面談できる空き枠を自動で探します。候補を出すときと予約を確定する直前の2回、空きを確認するため、二重予約は起きません。本番では、お使いのGoogleカレンダーとつなぎ、担当者がふだん入れている予定をそのまま空き枠の判定に使います。"
        actions={
          <div className="flex items-center gap-1.5">
            <Button size="sm" onClick={() => setWeek((w) => Math.max(0, w - 1))} disabled={week === 0} aria-label="前の週">
              <ChevronLeft className="size-4" />
            </Button>
            <span className="tnum min-w-36 text-center text-sm font-semibold text-ink">
              {dayShort(days[0])} 〜 {dayShort(days[5])}
            </span>
            <Button size="sm" onClick={() => setWeek((w) => Math.min(2, w + 1))} disabled={week === 2} aria-label="次の週">
              <ChevronRight className="size-4" />
            </Button>
          </div>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-slate-600">
        {STAFF_IDS.map((st) => (
          <span key={st} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: STAFF[st].color }} />
            {STAFF[st].name}
            <span className="text-slate-400">
              （{STAFF[st].days.map((d) => "日月火水木金土"[d]).join("")}・{STAFF[st].from}〜{STAFF[st].to + 1}時）
            </span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm border border-slate-300 bg-white" />
          空き
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-slate-300" />
          ほかの予定
        </span>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] table-fixed border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70">
                <th className="w-16 px-2 py-2 text-[11px] font-semibold text-slate-500">時刻</th>
                {days.map((d) => (
                  <th key={d} className={cx("px-2 py-2 text-[12px] font-semibold", d === dateOf(s.clock) ? "text-brand-700" : "text-ink")}>
                    {dayShort(d)}
                    {d === dateOf(s.clock) && <span className="ml-1 rounded bg-brand-600 px-1 text-[10px] text-white">今日</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {HOURS.map((h) => (
                <tr key={h} className="border-b border-slate-100 last:border-0">
                  <td className="px-2 py-1.5 text-center text-[11px] text-slate-500 tnum">{h}:00</td>
                  {days.map((d) => {
                    const past = slotStart({ date: d, hour: h }) < s.clock;
                    const bookings = active.filter((b) => b.slot.date === d && b.slot.hour === h);
                    const free = freeStaff(s, { date: d, hour: h });
                    const states = STAFF_IDS.map((st) => ({ st, v: staffState(st, d, h) }));
                    const tip = states.map(({ st, v }) => `${STAFF[st].name}：${{ off: "勤務外", busy: "ほかの予定", booked: "面談", free: "空き", blocked: "同時予約で埋まった" }[v]}`).join("\n");
                    return (
                      <td key={d} className={cx("h-14 border-l border-slate-100 px-1.5 py-1 align-top", past && "bg-slate-50/80")} title={tip}>
                        <div className="flex h-full flex-col gap-1">
                          {bookings.map((b) => (
                            <Link
                              key={b.id}
                              href={`/applicants#${b.applicantId}`}
                              className={cx(
                                "flex items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-ink ring-1 ring-inset",
                                b.status === "hold" ? "bg-amber-50 ring-amber-300" : b.status === "done" ? "bg-slate-100 text-slate-500 ring-slate-200" : "bg-white ring-slate-200 hover:bg-slate-50",
                              )}
                            >
                              <span className="size-2 shrink-0 rounded-sm" style={{ background: STAFF[b.staff].color }} />
                              <span className="truncate">
                                {name(b.applicantId)}
                                <span className="font-normal text-slate-500">／{STAFF[b.staff].name}</span>
                                {b.status === "hold" && <span className="font-normal text-amber-700">（仮）</span>}
                              </span>
                            </Link>
                          ))}
                          {!past && (
                            <div className="mt-auto flex items-center gap-0.5" aria-hidden>
                              {states.map(({ st, v }) => (
                                <span
                                  key={st}
                                  className={cx(
                                    "h-1.5 flex-1 rounded-full",
                                    v === "free" && "border bg-white",
                                    v === "busy" && "bg-slate-300",
                                    v === "blocked" && "bg-rose-300",
                                    v === "off" && "bg-transparent",
                                  )}
                                  style={v === "booked" ? { background: STAFF[st].color } : v === "free" ? { borderColor: STAFF[st].color } : undefined}
                                />
                              ))}
                            </div>
                          )}
                          {!past && !bookings.length && free.length === 0 && weekday(d) !== 0 && <span className="text-[10px] text-slate-400">空きなし</span>}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Note icon={<Info className="size-4" />}>
          担当者の割り当ては「担当件数が少ない人を優先」または「順番に割り当て」から選べます（<Link href="/rules" className="font-semibold underline">自動化のルール</Link>）。
          いまの担当件数：{load.map(({ st, n }) => `${STAFF[st].name} ${n}件`).join("・")}
        </Note>
        <Note tone="slate">各マスの下の細い線は、左から山本・佐々木・中村の状態です（枠線＝空き、灰色＝ほかの予定、塗り＝面談）。マスにカーソルを合わせると内訳が表示されます。</Note>
      </div>
    </div>
  );
}
