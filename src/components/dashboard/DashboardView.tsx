"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Ban,
  BellRing,
  Bot,
  CalendarCheck,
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
import { CATEGORY, CATEGORY_ORDER, MEDIA_LABEL, MONTH_BASE } from "@/lib/data";
import { useDemoState } from "@/lib/store";
import { dateOf, shortDateTime } from "@/lib/time";
import type { DemoState, LogKind } from "@/lib/types";
import { Card, CardHeader, Note, PageHeader, cx } from "@/components/ui";

const yen = (n: number) => `${Math.round(n).toLocaleString("ja-JP")}円`;
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");

type Row = { replies: number; invited: number; booked: number; done: number; recommended: number; offered: number; hired: number; cost: number };

function useNumbers(s: DemoState) {
  const trials = s.applicants.filter((a) => a.isTrial);
  const live = {
    replies: trials.length,
    invited: trials.filter((a) => a.messages.some((m) => m.template === "T00" && m.state === "sent")).length,
    booked: trials.filter((a) => s.bookings.some((b) => b.applicantId === a.id && b.status === "booked")).length,
  };
  const byCategory = { ...MONTH_BASE.byCategory };
  for (const a of trials) if (a.category && a.confidence !== undefined) byCategory[a.category] += 1;
  const A: Row = { ...MONTH_BASE.A, replies: MONTH_BASE.A.replies + live.replies, invited: MONTH_BASE.A.invited + live.invited, booked: MONTH_BASE.A.booked + live.booked };
  const B: Row = { ...MONTH_BASE.B };
  const keys = Object.keys(A) as (keyof Row)[];
  const total = Object.fromEntries(keys.map((k) => [k, A[k] + B[k]])) as Row;
  const nightBookings = trials.reduce((n, a) => n + a.messages.filter((m) => m.channel === "web" && (Number(m.at.slice(11, 13)) >= 21 || Number(m.at.slice(11, 13)) < 8)).length, 0);
  return { A, B, total, byCategory, offHoursBookings: MONTH_BASE.offHoursBookings + nightBookings };
}

const LOG_ICON: Record<LogKind, LucideIcon> = {
  classify: Bot,
  send: Send,
  book: CalendarCheck2,
  hold: CalendarClock,
  human: Hand,
  stop: Ban,
  notify: BellRing,
  page: CalendarCheck,
  remind: CalendarClock,
  correct: Pencil,
  approve: Hand,
  error: TriangleAlert,
};

export function DashboardView() {
  const s = useDemoState();
  const n = useNumbers(s);
  const today = dateOf(s.clock);
  const staffMinutes = Math.round((n.A.replies * MONTH_BASE.staffSeconds) / 60);

  const attention: { label: string; sub: string; value: number; icon: LucideIcon; tone: "critical" | "warning" | "info" | "good"; href: string }[] = [
    { label: "RDSの新着", sub: "定型文の送信・内容の確認（1件約30秒）", value: s.applicants.filter((a) => a.status === "rds").length, icon: MessageSquareText, tone: "warning", href: "/applicants" },
    { label: "要確認", sub: "苦情・個別相談・健康・判断不能など", value: s.applicants.filter((a) => a.status === "review").length, icon: CircleAlert, tone: "warning", href: "/applicants" },
    { label: "承認待ち", sub: "送信前に担当者の確認が必要", value: s.applicants.filter((a) => a.status === "approval").length, icon: Hand, tone: "warning", href: "/applicants" },
    { label: "本日の面談", sub: "予約済み", value: s.bookings.filter((b) => b.status === "booked" && b.slot.date === today).length, icon: CalendarCheck2, tone: "good", href: "/calendar" },
    { label: "エラー", sub: "送信失敗など（担当者にも通知）", value: s.log.filter((l) => l.kind === "error").length, icon: OctagonX, tone: "critical", href: "/applicants#a9" },
  ];

  const funnel = [
    { label: "返信", value: n.total.replies },
    { label: "予約ページ案内", value: n.total.invited },
    { label: "面談予約", value: n.total.booked },
    { label: "面談実施", value: n.total.done },
    { label: "推薦", value: n.total.recommended },
    { label: "内定", value: n.total.offered },
    { label: "決定", value: n.total.hired },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="管理画面"
        title="今日の要対応と、今月のKPI"
        description={`担当者が見るべきものだけを上に、KPI・歩留まり・CPAを下にまとめています。集計期間：${MONTH_BASE.period}（数値は架空。「体験」で操作した分はRDSの行に加算されます）`}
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

      {/* スピードと手間 */}
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600">
            <Timer className="size-4 text-brand-600" />
            RDSの新着から予約ページの案内まで（平均）
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[34px] font-bold leading-none text-ink">{MONTH_BASE.inviteMinutes}</span>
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
            夜間・休日に予約ページから入った予約
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[34px] font-bold leading-none text-ink">{n.offHoursBookings}</span>
            <span className="text-sm font-semibold text-slate-500">件</span>
          </div>
          <p className="mt-2 text-[12px] text-slate-500">担当者がいない21時〜翌8時・休日の予約。確定の連絡と前日のご案内まで、担当者の操作なしで進みました</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600">
            <Hand className="size-4 text-brand-600" />
            担当者の手作業（RDSの定型文の送信）
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[34px] font-bold leading-none text-ink">約{staffMinutes}</span>
            <span className="text-sm font-semibold text-slate-500">分／期間中</span>
          </div>
          <p className="mt-2 text-[12px] text-slate-500">RDSの返信 {n.A.replies}件 × 約{MONTH_BASE.staffSeconds}秒。月50〜60件なら月30分ほどです</p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="歩留まり（返信から決定まで）" sub="各段階の人数。棒にカーソルを合わせると、前の段階からの割合が出ます。推薦・内定・決定は担当者が登録します。" />
          <BarList rows={funnel.map((f, i) => ({ ...f, tip: i === 0 ? `${f.label} ${f.value}名` : `${f.label} ${f.value}名（${funnel[i - 1].label}の ${pct(f.value, funnel[i - 1].value)}）` }))} unit="名" />
          <dl className="grid grid-cols-3 gap-2 border-t border-slate-100 px-5 py-3">
            {[
              ["面談予約率", pct(n.total.booked, n.total.replies), "予約 ÷ 返信"],
              ["面談実施率", pct(n.total.done, n.total.booked), "実施 ÷ 予約"],
              ["決定率", pct(n.total.hired, n.total.done), "決定 ÷ 実施"],
            ].map(([k, v, d]) => (
              <div key={k}>
                <dt className="text-[11px] text-slate-500">{k}</dt>
                <dd className="text-[20px] font-bold text-ink">{v}</dd>
                <dd className="text-[10.5px] text-slate-400">{d}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card>
          <CardHeader title="メール・SMSで届いた返信の分類（今月）" sub="予約後の変更・質問など、AIが6つに分類した件数。RDSで届いた返信はAIが読まず、担当者が確認します。" />
          <BarList
            rows={CATEGORY_ORDER.map((c) => {
              const total = CATEGORY_ORDER.reduce((x, k) => x + n.byCategory[k], 0);
              return { label: CATEGORY[c].short, value: n.byCategory[c], tip: `${CATEGORY[c].label} ${n.byCategory[c]}件（分類した返信の ${pct(n.byCategory[c], total)}）` };
            })}
            unit="件"
          />
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="媒体別の費用対効果（CPA）" sub="返信数だけでなく、面談・決定1件にいくらかかったかで比べます。媒体を追加すると行が増えます。" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-right text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                <th className="px-5 py-2.5 text-left font-semibold">媒体</th>
                <th className="px-3 py-2.5 font-semibold">媒体費用</th>
                <th className="px-3 py-2.5 font-semibold">返信</th>
                <th className="px-3 py-2.5 font-semibold">面談予約</th>
                <th className="px-3 py-2.5 font-semibold">面談実施</th>
                <th className="px-3 py-2.5 font-semibold">推薦</th>
                <th className="px-3 py-2.5 font-semibold">決定</th>
                <th className="px-3 py-2.5 font-semibold">面談予約率</th>
                <th className="px-3 py-2.5 font-semibold">返信単価</th>
                <th className="px-3 py-2.5 font-semibold">面談単価</th>
                <th className="px-5 py-2.5 font-semibold">決定単価</th>
              </tr>
            </thead>
            <tbody className="tnum">
              {[
                { name: MEDIA_LABEL.A, d: n.A },
                { name: MEDIA_LABEL.B, d: n.B },
                { name: "合計", d: n.total },
              ].map(({ name, d }) => (
                <tr key={name} className={cx("border-b border-slate-50 last:border-0", name === "合計" && "bg-slate-50/70 font-semibold")}>
                  <td className="px-5 py-2.5 text-left font-semibold text-ink">{name}</td>
                  <td className="px-3 py-2.5">{yen(d.cost)}</td>
                  <td className="px-3 py-2.5">{d.replies}</td>
                  <td className="px-3 py-2.5">{d.booked}</td>
                  <td className="px-3 py-2.5">{d.done}</td>
                  <td className="px-3 py-2.5">{d.recommended}</td>
                  <td className="px-3 py-2.5">{d.hired}</td>
                  <td className="px-3 py-2.5">{pct(d.booked, d.replies)}</td>
                  <td className="px-3 py-2.5">{d.replies ? yen(d.cost / d.replies) : "—"}</td>
                  <td className="px-3 py-2.5">{d.done ? yen(d.cost / d.done) : "—"}</td>
                  <td className="px-5 py-2.5">{d.hired ? yen(d.cost / d.hired) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 px-5 py-2.5 text-[11.5px] text-slate-500">
          面談単価＝媒体費用 ÷ 面談実施者数、決定単価＝媒体費用 ÷ 決定者数。媒体費用は管理画面で月ごとに入力します。健康に関する情報は評価の指標に使いません。
        </p>
      </Card>

      <Card className="mt-4">
        <CardHeader icon={<Bot className="size-4.5" />} title="自動対応の記録" sub="通知・予約・送信・AIの判断を、すべて時刻つきで残します。あとから「なぜそうなったか」を確認できます。" />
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
        <Note tone="slate">画面の数値・人名はすべて架空です。本番では、媒体ごと・求人ごと・担当者ごとにも切り替えて比べられるようにし、CSVで書き出せるようにします。</Note>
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
