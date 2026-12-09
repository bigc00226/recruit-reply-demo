import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { CalendarCheck, Mail, MessageSquareText, Smartphone } from "lucide-react";
import { CATEGORY } from "@/lib/data";
import type { ApplicantStatus, Category, Channel } from "@/lib/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/* ---------- カード・ボタン ---------- */

const HAS_BG = /(^|\s)bg-/;
const HAS_BORDER_COLOR = /(^|\s)border-(slate|gray|teal|emerald|amber|rose|brand|sky|violet|white|black|transparent|\[)/;

export function Card({ className, children, ...rest }: ComponentProps<"div">) {
  const c = className ?? "";
  return (
    <div
      className={cx("rounded-xl border shadow-[0_1px_2px_rgba(16,24,40,0.04)]", !HAS_BG.test(c) && "bg-white", !HAS_BORDER_COLOR.test(c) && "border-slate-200/90", c)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, sub, icon, right }: { title: ReactNode; sub?: ReactNode; icon?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && <div className="mt-0.5 text-brand-600">{icon}</div>}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-snug text-ink">{title}</h3>
          {sub && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{sub}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "success";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 shadow-sm shadow-brand-900/10 disabled:bg-slate-300",
  secondary: "bg-white text-ink ring-1 ring-inset ring-slate-300 hover:bg-slate-50 disabled:text-slate-400",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-ink disabled:text-slate-300",
  danger: "bg-rose-600 text-white hover:bg-rose-700 disabled:bg-slate-300",
  success: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm disabled:bg-slate-300",
};

const SIZE = { sm: "h-8 px-3 text-xs", md: "h-9 px-3.5 text-[13px]", lg: "h-11 px-5 text-sm" };

export function Button({ variant = "secondary", size = "md", className, ...rest }: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      type="button"
      className={cx("inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed", SIZE[size], BTN[variant], className)}
      {...rest}
    />
  );
}

export function ButtonLink({ href, variant = "secondary", size = "md", className, children }: { href: string; variant?: BtnVariant; size?: "sm" | "md" | "lg"; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={cx("inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors", SIZE[size], BTN[variant], className)}>
      {children}
    </Link>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-xs font-semibold tracking-wide text-brand-600">{eyebrow}</div>}
        <h1 className="text-[22px] font-bold leading-tight tracking-tight text-ink sm:text-2xl">{title}</h1>
        {description && <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type Tone = "slate" | "brand" | "amber" | "rose" | "emerald" | "sky" | "violet";
const TONES: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-700",
  brand: "bg-brand-50 text-brand-800",
  amber: "bg-amber-50 text-amber-900",
  rose: "bg-rose-50 text-rose-700",
  emerald: "bg-emerald-50 text-emerald-800",
  sky: "bg-sky-50 text-sky-800",
  violet: "bg-violet-50 text-violet-800",
};

export function Pill({ children, tone = "slate", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap", TONES[tone], className)}>{children}</span>;
}

export function Note({ children, tone = "brand", icon }: { children: ReactNode; tone?: "brand" | "amber" | "slate"; icon?: ReactNode }) {
  const tones = {
    brand: "border-brand-200 bg-brand-50/70 text-brand-950",
    amber: "border-amber-200 bg-amber-50 text-amber-950",
    slate: "border-slate-200 bg-slate-50 text-slate-700",
  };
  return (
    <div className={cx("flex gap-2.5 rounded-lg border px-3.5 py-2.5 text-[13px] leading-relaxed", tones[tone])}>
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ---------- 分類・状態 ---------- */

export function CategoryBadge({ category, size = "md" }: { category?: Category; size?: "sm" | "md" }) {
  if (!category) return <span className="text-xs text-slate-400">—</span>;
  const c = CATEGORY[category];
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full font-semibold ring-1 ring-inset whitespace-nowrap", CAT_STYLE[c.tone], size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs")}>
      <span className={cx("size-1.5 rounded-full", CAT_DOT[c.tone])} />
      {c.label}
    </span>
  );
}

const CAT_STYLE: Record<string, string> = {
  brand: "bg-brand-50 text-brand-800 ring-brand-600/20",
  sky: "bg-sky-50 text-sky-800 ring-sky-600/20",
  slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
  violet: "bg-violet-50 text-violet-800 ring-violet-600/20",
  rose: "bg-rose-50 text-rose-700 ring-rose-600/20",
  amber: "bg-amber-50 text-amber-900 ring-amber-600/25",
};
const CAT_DOT: Record<string, string> = {
  brand: "bg-brand-500",
  sky: "bg-sky-500",
  slate: "bg-slate-400",
  violet: "bg-violet-500",
  rose: "bg-rose-500",
  amber: "bg-amber-500",
};

export const STATUS: Record<ApplicantStatus, { label: string; tone: Tone }> = {
  rds: { label: "RDSの新着（担当者の確認待ち）", tone: "amber" },
  invited: { label: "予約ページを案内済み", tone: "sky" },
  proposed: { label: "候補を提示済み", tone: "sky" },
  booked: { label: "面談予約済み", tone: "emerald" },
  done: { label: "面談実施", tone: "brand" },
  hired: { label: "決定", tone: "brand" },
  waiting: { label: "保留（時期未定）", tone: "slate" },
  stopped: { label: "送信停止", tone: "violet" },
  review: { label: "担当者の確認待ち", tone: "amber" },
  approval: { label: "送信の承認待ち", tone: "amber" },
};

export function StatusPill({ status }: { status: ApplicantStatus }) {
  const s = STATUS[status];
  return <Pill tone={s.tone}>{s.label}</Pill>;
}

export const CHANNEL: Record<Channel, { label: string; icon: typeof Mail }> = {
  rds: { label: "RDS", icon: MessageSquareText },
  mail: { label: "メール", icon: Mail },
  sms: { label: "SMS", icon: Smartphone },
  web: { label: "予約ページ", icon: CalendarCheck },
};

export function ChannelTag({ channel }: { channel: Channel }) {
  const c = CHANNEL[channel];
  const Icon = c.icon;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
      <Icon className="size-3.5" />
      {c.label}
    </span>
  );
}

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-3">
      <h2 className="text-[15px] font-bold text-ink">{children}</h2>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}
