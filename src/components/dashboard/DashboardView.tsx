"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Ban,
  Bot,
  CalendarCheck2,
  CalendarClock,
  CircleAlert,
  Hand,
  MessageSquareText,
  Moon,
  OctagonX,
  Pencil,
  Send,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { CATEGORY, CATEGORY_ORDER, MONTH_BASE } from "@/lib/data";
import { useDemoState } from "@/lib/store";
import { dateOf, shortDateTime } from "@/lib/time";
import type { DemoState, LogKind } from "@/lib/types";
import { Card, CardHeader, Note, PageHeader, cx } from "@/components/ui";

const yen = (n: number) => `${Math.round(n).toLocaleString("ja-JP")}円`;
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");

function useNumbers(s: DemoState) {
  const trials = s.applicants.filter((a) => a.isTrial);
  const live = {
    replies: trials.length,
    valid: trials.filter((a) => a.category === "interview" || a.category === "question").length,
    booked: trials.filter((a) => a.bookingId && s.bookings.some((b) => b.id === a.bookingId && b.status === "booked")).length,
  };
  const byCategory = { ...MONTH_BASE.byCategory };
  for (const a of trials) if (a.category) byCategory[a.category] += 1;
  const A = {
    replies: MONTH_BASE.replies.A + live.replies,
    valid: MONTH_BASE.valid.A + live.valid,
    booked: MONTH_BASE.booked.A + live.booked,
    done: MONTH_BASE.done.A,
    hired: MONTH_BASE.hired.A,
    cost: MONTH_BASE.cost.A,
  };
  const B = { replies: MONTH_BASE.replies.B, valid: MONTH_BASE.valid.B, booked: MONTH_BASE.booked.B, done: MONTH_BASE.done.B, hired: MONTH_BASE.hired.B, cost: MONTH_BASE.cost.B };
  const total = {
    replies: A.replies + B.replies,
    valid: A.valid + B.valid,
    booked: A.booked + B.booked,
    done: A.done + B.done,
    hired: A.hired + B.hired,
    cost: A.cost + B.cost,
  };
  const night = trials.reduce((n, a) => n + a.messages.filter((m) => m.from === "applicant" && (Number(m.at.slice(11, 13)) >= 21 || Number(m.at.slice(11, 13)) < 8)).length, 0);
  return { A, B, total, byCategory, offHours: MONTH_BASE.offHours + night };
}

const LOG_ICON: Record<LogKind, LucideIcon> = {
  classify: Bot,
  send: Send,
  book: CalendarCheck2,
  hold: CalendarClock,
  human: Hand,
  stop: Ban,
  followup: MessageSquareText,
  remind: CalendarClock,
  correct: Pencil,
  approve: Hand,
  error: TriangleAlert,
};

export function DashboardView() {
  const s = useDemoState();
  const n = useNumbers(s);
  const today = dateOf(s.clock);

  const attention: { label: string; sub: string; value: number; icon: LucideIcon; tone: "critical" | "warning" | "info" | "good"; href: string }[] = [
    { label: "要確認", sub: "苦情・個別相談・判断不能など", value: s.applicants.filter((a) => a.status === "review").length, icon: CircleAlert, tone: "warning", href: "/applicants" },
    { label: "承認待ち", sub: "送信前に担当者の確認が必要", value: s.applicants.filter((a) => a.status === "approval").length, icon: Hand, tone: "warning", href: "/applicants" },
    { label: "追客予定", sub: "未返信の方への自動フォロー", value: s.applicants.filter((a) => a.status === "proposed" && !a.stopped && a.followNext).length, icon: MessageSquareText, tone: "info", href: "/applicants" },
    { label: "本日の面談", sub: "予約済み", value: s.bookings.filter((b) => b.status === "booked" && b.slot.date === today).length, icon: CalendarCheck2, tone: "good", href: "/calendar" },
    { label: "エラー", sub: "送信失敗など", value: s.log.filter((l) => l.kind === "error").length, icon: OctagonX, tone: "critical", href: "/applicants#a2" },
  ];

  const funnel = [
    { label: "総返信", value: n.total.replies },
    { label: "有効返信", value: n.total.valid },
    { label: "面談予約", value: n.total.booked },
    { label: "面談実施", value: n.total.done },
    { label: "決定", value: n.total.hired },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="管理画面"
        title="今日の要対応と、今月の成果"
        description={`担当者が見るべきものだけを上に、成果の数字を下にまとめています。集計期間：${MONTH_BASE.period}（数値は架空。「返信を試す」で操作した分は媒体Aに加算されます）`}
      />

      {/* 要対応 */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {attention.map((t) => (
          <Link key={t.label} href={t.href} className="group">
            <Card className="h-full p-4 transition-colors group-hover:border-brand-300">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink">
                <StatusIcon tone={t.tone} icon={t.icon} />
                {t.label}
              </div>
              <div className="mt-2 text-[28px] font-bold leading-none text-ink">
                {t.value}
                <span className="ml-1 text-sm font-semibold text-slate-500">件</span>
              </div>
              <div className="mt-1.5 text-[11.5px] text-slate-500">{t.sub}</div>
            </Card>
          </Link>
        ))}
      </div>

      {/* スピード */}
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600">
            <Timer className="size-4 text-brand-600" />
            返信から初回連絡まで（平均）
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[34px] font-bold leading-none text-ink">{MONTH_BASE.firstReplyMinutes}</span>
            <span className="text-sm font-semibold text-slate-500">分</span>
          </div>
          <p className="mt-2 text-[12px] text-slate-500">
            導入前（手作業）：平均 <b className="font-semibold text-slate-700">{MONTH_BASE.beforeHours}時間</b>
            ｜導入前の数字を先に計測しておき、効果を比べる想定です
          </p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600">
            <Moon className="size-4 text-brand-600" />
            夜間・休日に自動で対応した返信
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[34px] font-bold leading-none text-ink">{n.offHours}</span>
            <span className="text-sm font-semibold text-slate-500">件</span>
          </div>
          <p className="mt-2 text-[12px] text-slate-500">担当者がいない21時〜翌8時・休日の返信。以前は翌営業日の対応でした</p>
        </Card>
        <Card className="p-5">
          <div className="text-[12.5px] font-bold text-slate-600">転換率</div>
          <dl className="mt-2 grid grid-cols-3 gap-2">
            {[
              ["面談予約率", pct(n.total.booked, n.total.valid), "予約 ÷ 有効返信"],
              ["面談実施率", pct(n.total.done, n.total.booked), "実施 ÷ 予約"],
              ["総返信比", pct(n.total.done, n.total.replies), "実施 ÷ 総返信"],
            ].map(([k, v, d]) => (
              <div key={k}>
                <dt className="text-[11px] text-slate-500">{k}</dt>
                <dd className="text-[20px] font-bold text-ink">{v}</dd>
                <dd className="text-[10.5px] text-slate-400">{d}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="返信から決定まで（今月）" sub="各段階の人数。棒にカーソルを合わせると、前の段階からの割合が出ます。" />
          <BarList rows={funnel.map((f, i) => ({ ...f, tip: i === 0 ? `${f.label} ${f.value}名` : `${f.label} ${f.value}名（${funnel[i - 1].label}の ${pct(f.value, funnel[i - 1].value)}）` }))} unit="名" />
        </Card>
        <Card>
          <CardHeader title="返信の分類（今月）" sub="AIが6つに分類した結果。有効返信＝面談希望＋質問・条件確認（定義は要件整理で決めます）。" />
          <BarList
            rows={CATEGORY_ORDER.map((c) => ({ label: CATEGORY[c].label, value: n.byCategory[c], tip: `${CATEGORY[c].label} ${n.byCategory[c]}件（総返信の ${pct(n.byCategory[c], n.total.replies)}）` }))}
            unit="件"
          />
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="媒体別の費用対効果" sub="返信数だけでなく、面談・決定にいくらかかったかで比べます。媒体を追加すると行が増えます。" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-right text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                <th className="px-5 py-2.5 text-left font-semibold">媒体</th>
                <th className="px-3 py-2.5 font-semibold">集客費用</th>
                <th className="px-3 py-2.5 font-semibold">総返信</th>
                <th className="px-3 py-2.5 font-semibold">有効返信</th>
                <th className="px-3 py-2.5 font-semibold">面談予約</th>
                <th className="px-3 py-2.5 font-semibold">面談実施</th>
                <th className="px-3 py-2.5 font-semibold">決定</th>
                <th className="px-3 py-2.5 font-semibold">面談予約率</th>
                <th className="px-3 py-2.5 font-semibold">面談獲得単価</th>
                <th className="px-5 py-2.5 font-semibold">決定獲得単価</th>
              </tr>
            </thead>
            <tbody className="tnum">
              {[
                { name: "媒体A", d: n.A },
                { name: "媒体B（試験導入）", d: n.B },
                { name: "合計", d: n.total },
              ].map(({ name, d }) => (
                <tr key={name} className={cx("border-b border-slate-50 last:border-0", name === "合計" && "bg-slate-50/70 font-semibold")}>
                  <td className="px-5 py-2.5 text-left font-semibold text-ink">{name}</td>
                  <td className="px-3 py-2.5">{yen(d.cost)}</td>
                  <td className="px-3 py-2.5">{d.replies}</td>
                  <td className="px-3 py-2.5">{d.valid}</td>
                  <td className="px-3 py-2.5">{d.booked}</td>
                  <td className="px-3 py-2.5">{d.done}</td>
                  <td className="px-3 py-2.5">{d.hired}</td>
                  <td className="px-3 py-2.5">{pct(d.booked, d.valid)}</td>
                  <td className="px-3 py-2.5">{d.done ? yen(d.cost / d.done) : "—"}</td>
                  <td className="px-5 py-2.5">{d.hired ? yen(d.cost / d.hired) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 px-5 py-2.5 text-[11.5px] text-slate-500">面談獲得単価＝集客費用 ÷ 面談実施者数、決定獲得単価＝集客費用 ÷ 決定者数。健康に関する情報は評価の指標に使いません。</p>
      </Card>

      <Card className="mt-4">
        <CardHeader icon={<Bot className="size-4.5" />} title="自動対応の記録" sub="AIと自動処理が行ったことを、すべて時刻つきで残します。あとから「なぜそう判断したか」を確認できます。" />
        <ul className="divide-y divide-slate-50">
          {[...s.log]
            .sort((a, b) => b.at.localeCompare(a.at))
            .slice(0, 14)
            .map((l) => {
              const Icon = LOG_ICON[l.kind];
              return (
                <li key={l.id} className="flex items-center gap-3 px-5 py-2 text-[12.5px]">
                  <span className="w-20 shrink-0 text-slate-400 tnum">{shortDateTime(l.at)}</span>
                  <Icon className={cx("size-4 shrink-0", l.kind === "error" ? "text-rose-600" : l.kind === "human" ? "text-amber-600" : "text-brand-600")} />
                  {l.applicantId ? (
                    <Link href={`/applicants#${l.applicantId}`} className="min-w-0 truncate text-slate-700 hover:text-brand-700 hover:underline">
                      {l.text}
                    </Link>
                  ) : (
                    <span className="min-w-0 truncate text-slate-700">{l.text}</span>
                  )}
                </li>
              );
            })}
        </ul>
      </Card>

      <div className="mt-4">
        <Note tone="slate">画面の数値・人名はすべて架空です。本番では、媒体ごと・求人ごと・設定ごと（追客の間隔や候補日時の出し方）にも切り替えて比べられるようにします。</Note>
      </div>
    </div>
  );
}

const TONE = {
  critical: "text-[#dc3c3d]",
  warning: "text-[#c98a00]",
  info: "text-sky-600",
  good: "text-[#0aac23]",
};

function StatusIcon({ tone, icon: Icon }: { tone: keyof typeof TONE; icon: LucideIcon }) {
  return <Icon className={cx("size-4", TONE[tone])} aria-hidden />;
}

function BarList({ rows, unit }: { rows: { label: string; value: number; tip: string }[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="px-5 py-4">
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li
            key={r.label}
            className="relative grid grid-cols-[96px_minmax(0,1fr)_52px] items-center gap-3 py-0.5"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            tabIndex={0}
            aria-label={r.tip}
          >
            <span className="truncate text-[12.5px] text-slate-600">{r.label}</span>
            <span className="relative h-5">
              <span className="absolute inset-y-0 left-0 rounded-r-[4px] bg-brand-600 transition-[width]" style={{ width: `${Math.max((r.value / max) * 100, 0.8)}%`, opacity: hover === null || hover === i ? 1 : 0.55 }} />
            </span>
            <span className="text-right text-[12.5px] font-semibold text-ink tnum">
              {r.value}
              <span className="ml-0.5 text-[11px] font-normal text-slate-500">{unit}</span>
            </span>
            {hover === i && (
              <span className="pointer-events-none absolute -top-8 left-[108px] z-10 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-[11.5px] text-white shadow-lg">{r.tip}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
