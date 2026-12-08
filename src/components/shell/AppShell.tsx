"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChevronRight,
  Clock,
  FastForward,
  FileText,
  House,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Users,
  X,
} from "lucide-react";
import { CLOCK_PRESETS } from "@/lib/data";
import { advanceClock } from "@/lib/engine";
import { commit, getState, resetDemo, useDemoState, useHydrated } from "@/lib/store";
import { addHours, dateTimeLabel, hourOf, inQuiet, weekday } from "@/lib/time";
import { Button, cx } from "@/components/ui";
import { Portal } from "@/components/Portal";

const NAV = [
  { href: "/", label: "はじめに", sub: "自動化の範囲と全体の流れ", icon: House },
  { href: "/try", label: "返信を試す", sub: "求職者になって返信してみる", icon: MessageSquareText, hot: true },
  { href: "/applicants", label: "応募者・対応履歴", sub: "一覧・個別履歴・承認", icon: Users },
  { href: "/calendar", label: "面談カレンダー", sub: "空き枠・担当者の割り当て", icon: CalendarDays },
  { href: "/dashboard", label: "管理画面・KPI", sub: "要対応・成果の集計", icon: LayoutDashboard },
  { href: "/rules", label: "自動化のルール", sub: "夜間・休日の自動対応", icon: SlidersHorizontal },
  { href: "/job-ads", label: "求人原稿の作成", sub: "追加開発の試作イメージ", icon: FileText, extra: true },
] as const;

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#164e4b" />
      <path d="M8 11.5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6l-4 3v-3a3 3 0 0 1-3-3z" fill="#ade3dc" />
      <path d="m12.5 14.6 2.2 2.2 4.6-4.6" stroke="#164e4b" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function useBadges(): Record<string, string | null> {
  const s = useDemoState();
  const review = s.applicants.filter((a) => a.status === "review" || a.status === "approval").length;
  return { "/applicants": review ? `要確認 ${review}` : null };
}

function ClockControl({ onEvents }: { onEvents: (e: string[], label: string) => void }) {
  const s = useDemoState();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", h);
    return () => window.removeEventListener("mousedown", h);
  }, [open]);

  const h = hourOf(s.clock);
  const night = inQuiet(h, 21, 8);
  const holiday = weekday(s.clock.slice(0, 10)) === 0;

  const go = (to: string, label: string) => {
    const cur = getState();
    if (to > cur.clock) {
      const r = advanceClock(cur, to);
      commit(r.state);
      onEvents(r.events, label);
    } else {
      commit({ ...cur, clock: to });
      onEvents([], label);
    }
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cx(
          "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left ring-1 ring-inset transition-colors",
          night ? "bg-slate-900 text-white ring-slate-700 hover:bg-slate-800" : "bg-white text-ink ring-slate-300 hover:bg-slate-50",
        )}
        aria-expanded={open}
      >
        {night ? <Moon className="size-4 text-amber-300" /> : <Sun className="size-4 text-amber-500" />}
        <span className="leading-tight">
          <span className={cx("hidden text-[10px] sm:block", night ? "text-slate-300" : "text-slate-500")}>デモ内の時刻{holiday ? "（休日）" : night ? "（担当者不在）" : ""}</span>
          <span className="tnum block whitespace-nowrap text-[12px] font-semibold sm:text-[13px]">{dateTimeLabel(s.clock)}</span>
        </span>
        <ChevronRight className={cx("size-4 transition-transform", open && "rotate-90")} />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 animate-fade-up rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="px-2 pb-1.5 pt-1 text-[11px] font-semibold text-slate-500">時刻を切り替える</div>
          {CLOCK_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => go(p.clock, p.label)}
              className={cx("flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-slate-50", s.clock === p.clock && "bg-brand-50")}
            >
              {p.id === "night" ? <Moon className="mt-0.5 size-4 text-slate-500" /> : <Sun className="mt-0.5 size-4 text-amber-500" />}
              <span>
                <span className="block text-[13px] font-semibold text-ink">
                  {p.label}　<span className="tnum font-normal text-slate-500">{dateTimeLabel(p.clock)}</span>
                </span>
                <span className="block text-[11px] text-slate-500">{p.note}</span>
              </span>
            </button>
          ))}
          <div className="my-1.5 border-t border-slate-100" />
          <div className="px-2 pb-1.5 pt-1 text-[11px] font-semibold text-slate-500">時間を進める（追客・リマインドが動きます）</div>
          <div className="flex gap-1.5 px-2 pb-1.5">
            {[3, 24, 72].map((n) => (
              <Button key={n} size="sm" onClick={() => go(addHours(getState().clock, n), `${n}時間進めました`)}>
                <FastForward className="size-3.5" />+{n}時間
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const badges = useBadges();
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<{ label: string; events: string[] } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.events.length ? 12000 : 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <Logo />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-2">
                <span className="truncate text-[15px] font-bold tracking-tight text-ink">応募者対応・面談設定 自動化システム</span>
                <span className="rounded bg-amber-400 px-1.5 py-px text-[10px] font-bold tracking-wider text-amber-950">DEMO</span>
              </div>
              <div className="hidden truncate text-[11px] text-slate-500 sm:block">人材紹介事業向け｜ご提案用の動作サンプル（会社名・人名・日時・数値はすべて架空です）</div>
            </div>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            {hydrated && <ClockControl onEvents={(events, label) => setToast({ label, events })} />}
            <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)} title="デモの状態を最初に戻します">
              <RotateCcw className="size-3.5" />
              <span className="hidden xl:inline">最初からやり直す</span>
            </Button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-2 py-1.5 lg:hidden">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cx("flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium", isActive(n.href) ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100")}
            >
              <n.icon className="size-3.5" />
              {n.label}
            </Link>
          ))}
        </nav>
      </header>

      <div className="flex flex-1">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
            {NAV.map((n) => {
              const active = isActive(n.href);
              const badge = hydrated ? badges[n.href] : null;
              return (
                <div key={n.href}>
                  {"extra" in n && (
                    <div className="mx-2 mb-1.5 mt-3 border-t border-slate-100 pt-3 text-[10px] font-bold tracking-wider text-slate-400">追加開発のご相談</div>
                  )}
                  <Link
                    href={n.href}
                    className={cx("group flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors", active ? "bg-brand-50 text-brand-900" : "text-slate-600 hover:bg-slate-50 hover:text-ink")}
                  >
                    <span className={cx("flex size-7 shrink-0 items-center justify-center rounded-md", active ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-500 group-hover:bg-slate-200")}>
                      <n.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold">
                        {n.label}
                        {"hot" in n && <span className="rounded bg-brand-600 px-1 py-px text-[9px] font-bold text-white">体験</span>}
                      </span>
                      <span className="block truncate text-[11px] text-slate-400">{n.sub}</span>
                    </span>
                    {badge && <span className="shrink-0 rounded-full bg-amber-400 px-1.5 py-px text-[10px] font-bold text-amber-950">{badge}</span>}
                  </Link>
                </div>
              );
            })}
          </nav>
          <div className="m-3 rounded-lg bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
            このデモはブラウザの中だけで動きます。AIの判定は簡易ルールで再現しており、入力した文章が外部に送られることはありません。本番では
            <b className="font-semibold text-slate-700">生成AI・カレンダー・メール／SMS配信</b>と連携します。
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className={cx("mx-auto max-w-[1400px] px-4 py-6 lg:px-8 lg:py-8", hydrated ? "animate-fade-in" : "opacity-0")}>{children}</div>
        </main>
      </div>

      {toast && (
        <Portal>
          <div className="fixed bottom-4 right-4 z-50 w-[min(420px,calc(100vw-2rem))] animate-fade-up rounded-xl border border-slate-200 bg-white p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <Clock className="size-4 text-brand-600" />
                {toast.label}
              </div>
              <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600" aria-label="閉じる">
                <X className="size-4" />
              </button>
            </div>
            {toast.events.length ? (
              <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-[12px] leading-relaxed text-slate-600">
                {toast.events.map((e, i) => (
                  <li key={i} className="tnum">
                    ・{e}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-[12px] text-slate-500">この間に自動で送るものはありませんでした。</p>
            )}
          </div>
        </Portal>
      )}

      {confirmReset && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm" onClick={() => setConfirmReset(false)}>
            <div className="w-full max-w-md animate-fade-up rounded-xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between">
                <h2 className="text-base font-bold text-ink">デモを最初からやり直しますか？</h2>
                <button type="button" onClick={() => setConfirmReset(false)} className="text-slate-400 hover:text-slate-600" aria-label="閉じる">
                  <X className="size-5" />
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">試した返信・予約・承認・設定の変更をすべて消して、最初の状態に戻します。</p>
              <div className="mt-5 flex justify-end gap-2">
                <Button onClick={() => setConfirmReset(false)}>キャンセル</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    resetDemo();
                    setConfirmReset(false);
                  }}
                >
                  <RotateCcw className="size-4" />
                  やり直す
                </Button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}
