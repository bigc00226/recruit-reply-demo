"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BellRing,
  CalendarCheck,
  CircleAlert,
  CircleCheck,
  CirclePause,
  Copy,
  Hand,
  Info,
  Moon,
  OctagonX,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Sun,
  UserRound,
  Zap,
} from "lucide-react";
import { BOOK_URL, CATEGORY, CHANNEL_HOW, CHANNEL_LABEL, NOTIFY_LABEL, SAMPLE_RDS, SAMPLE_REPLIES, STAFF, TEMPLATE_NAMES } from "@/lib/data";
import {
  activeBooking,
  bookViaPage,
  pageSlots,
  pendingRds,
  processReply,
  receiveNewRdsReply,
  receiveRdsNotice,
  resolveRdsCheck,
  sendRdsMessage,
  type Outcome,
  type ProcessResult,
  type Step,
} from "@/lib/engine";
import { commit, getState, useDemoState } from "@/lib/store";
import { dateTimeLabel, dayShort, hourOf, inQuiet, slotKey, slotLabel, weekday } from "@/lib/time";
import type { Applicant, ContactChannel, Slot } from "@/lib/types";
import { MessageList } from "@/components/messages/MessageList";
import { Button, CHANNEL, Card, CardHeader, CategoryBadge, Note, PageHeader, Pill, StatusPill, cx } from "@/components/ui";

const STEP_ICON = {
  ok: { icon: CircleCheck, cls: "text-emerald-600 bg-emerald-50 ring-emerald-200" },
  info: { icon: Info, cls: "text-sky-700 bg-sky-50 ring-sky-200" },
  warn: { icon: CircleAlert, cls: "text-amber-700 bg-amber-50 ring-amber-200" },
  stop: { icon: OctagonX, cls: "text-rose-600 bg-rose-50 ring-rose-200" },
} as const;

const OUTCOME_TONE: Record<Outcome["tone"], string> = {
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
  amber: "border-amber-200 bg-amber-50 text-amber-950",
  rose: "border-rose-200 bg-rose-50 text-rose-900",
  brand: "border-brand-200 bg-brand-50 text-brand-950",
  slate: "border-slate-200 bg-slate-50 text-slate-800",
};

const STAGES = ["RDSで返信が届く", "担当者が定型文を送る（約30秒）", "求職者が予約ページで予約", "その後の返信"];

type ReplyChannel = ContactChannel | "rds";

function stageOf(a: Applicant): number {
  const p = pendingRds(a);
  if (p?.template === "T00") return 1;
  if (a.status === "invited") return 2;
  return 3;
}

function trialNo(a: Applicant): string {
  return a.contact?.rdsId?.replace(/^RDS-T/, "") ?? "01";
}

export function TryView() {
  const state = useDemoState();
  const trials = state.applicants.filter((a) => a.isTrial);
  const [selected, setSelected] = useState<string | null>(null);
  const current = trials.find((a) => a.id === selected) ?? trials[0];
  const [result, setResult] = useState<{ steps: Step[]; outcome: Outcome; label: string } | null>(null);
  const [revealed, setRevealed] = useState(0);
  const chatEnd = useRef<HTMLDivElement>(null);
  const chatBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!result || revealed >= result.steps.length) return;
    const t = window.setTimeout(() => setRevealed((n) => n + 1), revealed === 0 ? 150 : 320);
    return () => window.clearTimeout(t);
  }, [result, revealed]);

  const lastMsgId = current?.messages.at(-1)?.id;
  const currentId = current?.id;
  // チャット欄だけをスクロールし、最後に実際にやり取りしたメッセージが見えるようにする（送信予定はその下）
  useEffect(() => {
    const box = chatBox.current;
    const mark = chatEnd.current;
    if (box && mark) box.scrollTo({ top: Math.max(0, mark.offsetTop - box.clientHeight + 16) });
  }, [currentId, lastMsgId]);

  const h = hourOf(state.clock);
  const night = inQuiet(h, 21, 8);
  const holiday = weekday(state.clock.slice(0, 10)) === 0;

  const show = (r: ProcessResult, label: string) => {
    commit(r.state);
    setResult({ steps: r.steps, outcome: r.outcome, label });
    setRevealed(0);
  };

  const start = () => {
    const r = receiveNewRdsReply(getState());
    setSelected(r.id);
    show(r, "RDSで「話を聞いてみたい」と返信が届きました");
  };

  const stage = current ? stageOf(current) : 0;
  const pending = current ? pendingRds(current) : undefined;
  const rdsCheck = current && current.status === "rds" && !pending;
  const lastRds = current?.messages.filter((m) => m.inRds).at(-1);

  return (
    <div>
      <PageHeader
        eyebrow="体験"
        title="RDSの返信から面談予約までを試す"
        description="RDSの新着通知から始まります。担当者の操作は、用意された定型文をRDSで1回送るだけです。そのあと求職者として予約ページで日時を選び、予約後にメール・SMS・RDSで返信してみてください。右側に、システムの判断が1段階ずつ表示されます。"
        actions={
          <Button variant="primary" onClick={start}>
            <Plus className="size-4" />
            新しいRDSの返信で試す
          </Button>
        }
      />

      {!current ? (
        <Card className="mx-auto max-w-2xl p-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <Sparkles className="size-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-ink">RDSに新しい返信が届いたところから始めます</h2>
          <ol className="mx-auto mt-4 max-w-md space-y-1.5 text-left text-[13px] leading-relaxed text-slate-600">
            {STAGES.map((s, i) => (
              <li key={s} className="flex gap-2">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
          <p className="mx-auto mt-3 max-w-md text-[12.5px] leading-relaxed text-slate-500">RDSの画面の自動操作や本文の自動取り込みは行いません（RDSの利用約款に合わせた設計です）。</p>
          <Button variant="primary" size="lg" className="mt-5" onClick={start}>
            <Zap className="size-4" />
            体験を始める
          </Button>
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          {/* 左：やり取りと操作 */}
          <div className="space-y-4">
            <Card>
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
                <UserRound className="size-4 text-slate-400" />
                <span className="text-sm font-bold text-ink">{current.name}</span>
                <span className="text-xs text-slate-500">
                  {current.job}｜RDS会員ID {current.contact?.rdsId}
                  {current.scoutBy && `｜スカウト送信：${STAFF[current.scoutBy].name}`}
                </span>
                <StatusPill status={current.status} />
                {trials.length > 1 && (
                  <select
                    className="ml-auto h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                    value={current.id}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      setResult(null);
                    }}
                    aria-label="体験用の応募者を切り替える"
                  >
                    {trials.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <ol className="flex flex-wrap gap-x-1 gap-y-1.5 border-b border-slate-100 px-5 py-2.5">
                {STAGES.map((s, i) => (
                  <li
                    key={s}
                    className={cx(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                      i < stage && "text-emerald-700",
                      i === stage && "bg-brand-50 text-brand-800 ring-1 ring-brand-200",
                      i > stage && "text-slate-400",
                    )}
                  >
                    {i < stage ? <CircleCheck className="size-3.5" /> : <span className="tnum">{i + 1}</span>}
                    {s}
                    {i < STAGES.length - 1 && <ArrowRight className="ml-1 size-3 text-slate-300" />}
                  </li>
                ))}
              </ol>
              <div ref={chatBox} className="relative max-h-[380px] overflow-y-auto bg-slate-50/60 px-4 py-4">
                <MessageList applicant={current} endRef={chatEnd} hideRdsButton />
              </div>
              <div className="border-t border-slate-100 p-4">
                {pending ? (
                  <StaffSendPanel
                    a={current}
                    onSend={() => show(sendRdsMessage(getState(), current.id, pending.id), `担当者が「${TEMPLATE_NAMES[pending.template ?? ""] ?? "メッセージ"}」をRDSで送信`)}
                  />
                ) : rdsCheck ? (
                  <RdsCheckPanel
                    text={lastRds?.text ?? ""}
                    onResolve={(k, label) => show(resolveRdsCheck(getState(), current.id, k), label)}
                  />
                ) : current.status === "invited" ? (
                  <BookingPage key={current.id} a={current} onBook={(r, label) => show(r, label)} />
                ) : (
                  <ReplyComposer key={current.id} a={current} onResult={(r, label) => show(r, label)} />
                )}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  {night ? <Moon className="size-4 text-slate-500" /> : <Sun className="size-4 text-amber-500" />}
                  デモ内の時刻：<b className="tnum font-semibold text-ink">{dateTimeLabel(state.clock)}</b>
                  {holiday ? "（休日）" : night ? "（担当者不在）" : ""}
                </span>
                <span>
                  モード：
                  <b className="font-semibold text-ink">{state.settings.mode === "trial" ? "試作（すべて承認後に送信）" : "本番（分類ごとのルール）"}</b>
                </span>
                <Link href="/rules" className="ml-auto inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
                  設定を変える
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
              <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                {night
                  ? `いまは深夜です。予約ページと、メール・SMSで届いた返信は、その場で自動で処理します（前日のご案内のSMSは${state.settings.smsQuietEnd}時以降に送ります）。RDSの新着は${NOTIFY_LABEL[state.settings.notifyTo]}に通知し、定型文の送信は翌朝になります。`
                  : "右上の時刻を「平日の深夜」に切り替えると、担当者がいない時間の動きを試せます。「時間を進める」で、前日のご案内が送られる様子も確認できます。"}
              </p>
            </Card>
          </div>

          {/* 右：判断の流れ */}
          <div className="space-y-4">
            <Card>
              <CardHeader icon={<Sparkles className="size-4.5" />} title="システムの判断" sub={result ? result.label : "操作すると、ここに処理の流れが表示されます。"} />
              {!result ? (
                <div className="space-y-2 px-5 py-5 text-[13px] text-slate-500">
                  {[
                    "RDSの新着通知メールを受信（本文は含まれない）",
                    "担当者へすぐに通知し、送る定型文を用意",
                    "担当者がRDSで1回送信（約30秒）",
                    "求職者が予約ページで日時を選ぶ（24時間）",
                    "空き枠を再確認して確保・カレンダー登録",
                    "予約確定のご連絡（SMSまたはメール）",
                    "前日のご案内を予約",
                    "その後のメール・SMSの返信はAIが分類して対応",
                  ].map((t, i) => (
                    <div key={t} className="flex items-center gap-3">
                      <span className="flex size-6 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-400">{i + 1}</span>
                      {t}
                    </div>
                  ))}
                </div>
              ) : (
                <ol className="relative space-y-0 px-5 py-4">
                  {result.steps.slice(0, revealed).map((s, i) => {
                    const st = STEP_ICON[s.status];
                    const Icon = st.icon;
                    const last = i === result.steps.length - 1;
                    return (
                      <li key={i} className="relative flex animate-fade-up gap-3 pb-4">
                        {!last && <span className="absolute left-[13px] top-7 h-[calc(100%-20px)] w-px bg-slate-200" />}
                        <span className={cx("relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full ring-1", st.cls)}>
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <div className="text-[13.5px] font-bold text-ink">{s.title}</div>
                          <ul className="mt-1 space-y-0.5 text-[12.5px] leading-relaxed text-slate-600">
                            {s.lines.map((l, j) => (
                              <li key={j}>{l}</li>
                            ))}
                          </ul>
                          {s.code && <div className="mt-1.5 rounded-md bg-slate-900 px-3 py-2 text-[12.5px] leading-relaxed text-slate-100">{s.code}</div>}
                        </div>
                      </li>
                    );
                  })}
                  {revealed < result.steps.length && (
                    <li className="flex items-center gap-3 pb-2 text-[12px] text-slate-400">
                      <CirclePause className="size-4 animate-soft-pulse" />
                      処理中…
                    </li>
                  )}
                </ol>
              )}
              {result && revealed >= result.steps.length && (
                <div className={cx("mx-5 mb-5 animate-fade-up rounded-lg border px-4 py-3 text-[13.5px] font-semibold", OUTCOME_TONE[result.outcome.tone])}>{result.outcome.headline}</div>
              )}
            </Card>

            <CurrentState a={current} />

            <Note tone="slate" icon={<Info className="size-4" />}>
              このデモでは、AIの判定をブラウザ内の簡易ルールで再現しています。本番では生成AIが読み取るため、言い回しの違いや誤字にも対応できます。判定に自信がない返信や、個別の相談・苦情・健康に関わる内容は、本番でも必ず担当者に回します。
            </Note>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- 担当者：RDSで定型文を送る ---------------- */

function StaffSendPanel({ a, onSend }: { a: Applicant; onSend: () => void }) {
  const m = pendingRds(a)!;
  const state = useDemoState();
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11.5px] font-bold text-amber-900 ring-1 ring-amber-200">
          <Hand className="size-3.5" />
          担当者の操作
        </span>
        <span className="text-[12.5px] font-bold text-ink">{TEMPLATE_NAMES[m.template ?? ""]}</span>
      </div>
      <p className="mb-2 text-[12px] leading-relaxed text-slate-600">
        <BellRing className="mr-1 inline size-3.5 text-brand-600" />
        {NOTIFY_LABEL[state.settings.notifyTo]}に通知が届いた想定です。RDSで{a.name}さんを開き、上の黄色い枠の文面を貼り付けて送ります。
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="lg"
          onClick={() => {
            void navigator.clipboard?.writeText(m.text).catch(() => {});
            onSend();
          }}
        >
          <Copy className="size-4" />
          コピーしてRDSで送信した
        </Button>
        <span className="text-[11.5px] text-slate-500">RDSの画面はシステムが操作しません。担当者の操作は1件約30秒です。</span>
      </div>
    </div>
  );
}

/* ---------------- 担当者：RDSの新着を確認して選ぶ ---------------- */

function RdsCheckPanel({ text, onResolve }: { text: string; onResolve: (k: "continue" | "reschedule" | "stop", label: string) => void }) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11.5px] font-bold text-amber-900 ring-1 ring-amber-200">
          <Hand className="size-3.5" />
          担当者の操作
        </span>
        <span className="text-[12.5px] font-bold text-ink">RDSで届いた返信を読んで、対応を選ぶ</span>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12.5px] leading-relaxed text-ink">
        <span className="mr-1 text-[11px] font-semibold text-slate-500">RDSで担当者が読む内容：</span>
        {text}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => onResolve("continue", "担当者が「予定どおり進める」を選択")}>
          <CircleCheck className="size-4 text-emerald-600" />
          予定どおり進める
        </Button>
        <Button onClick={() => onResolve("reschedule", "担当者が「日程を変える」を選択")}>
          <RefreshCw className="size-4 text-brand-600" />
          日程を変える
        </Button>
        <Button onClick={() => onResolve("stop", "担当者が「辞退・停止」を選択")}>
          <OctagonX className="size-4 text-violet-600" />
          辞退・停止
        </Button>
      </div>
      <p className="mt-2 text-[11.5px] text-slate-500">選ぶまでの間、この方への自動送信（前日のご案内など）は保留しています。</p>
    </div>
  );
}

/* ---------------- 求職者：予約ページ ---------------- */

function BookingPage({ a, onBook }: { a: Applicant; onBook: (r: ProcessResult, label: string) => void }) {
  const state = useDemoState();
  const days = useMemo(() => pageSlots(state, a), [state, a]);
  const no = trialNo(a);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [phone, setPhone] = useState(a.contact?.phone ?? (a.isTrial ? `090-0000-91${no}` : ""));
  const [email, setEmail] = useState(a.contact?.email ?? (a.isTrial ? `trial${no}@example.jp` : ""));
  const [prefer, setPrefer] = useState<ContactChannel>("sms");
  const [agree, setAgree] = useState(true);
  const [conflict, setConflict] = useState(false);
  const missing = !slot ? "日時を選んでください" : prefer === "sms" && !phone.trim() ? "SMSを希望する場合は電話番号を入力してください" : prefer === "mail" && !email.trim() ? "メールを希望する場合はメールアドレスを入力してください" : !agree ? "個人情報の取り扱いへの同意が必要です" : "";

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11.5px] font-bold text-sky-900 ring-1 ring-sky-200">
          <CalendarCheck className="size-3.5" />
          求職者の画面
        </span>
        <span className="text-[12.5px] font-bold text-ink">予約ページ</span>
        <span className="truncate text-[11.5px] text-slate-400">{BOOK_URL}</span>
      </div>
      <p className="mb-2 text-[12px] text-slate-600">
        オンライン面談（30〜45分）のご希望の日時をお選びください。
        {a.scoutBy && state.settings.scoutSenderFirst && <>（担当：{STAFF[a.scoutBy].name}の空き枠を表示しています）</>}
      </p>
      {days.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-[12px] text-slate-500">表示できる空き枠がありません。設定で担当者の割り当て方を変えると、ほかの担当者の枠も出せます。</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {days.map((d) => (
            <div key={d.date} className="min-w-0">
              <div className="mb-1 text-center text-[11.5px] font-bold text-slate-600">{dayShort(d.date)}</div>
              <div className="space-y-1">
                {d.hours.map((hh) => {
                  const s = { date: d.date, hour: hh };
                  const on = slot && slotKey(slot) === slotKey(s);
                  return (
                    <button
                      key={hh}
                      type="button"
                      onClick={() => setSlot(s)}
                      className={cx(
                        "tnum w-full rounded-md border px-1 py-1 text-[12px] font-semibold transition-colors",
                        on ? "border-brand-600 bg-brand-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50",
                      )}
                      aria-pressed={!!on}
                    >
                      {hh}:00
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-[11.5px] font-semibold text-slate-600">
          お名前
          <input value={a.name} disabled className="mt-0.5 h-8 w-full rounded-md border border-slate-200 bg-slate-50 px-2 text-[12.5px] text-slate-600" />
        </label>
        <label className="text-[11.5px] font-semibold text-slate-600">
          電話番号（SMSを受け取れる番号）
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className="tnum mt-0.5 h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-[12.5px]" />
        </label>
        <label className="text-[11.5px] font-semibold text-slate-600">
          メールアドレス
          <input value={email} onChange={(e) => setEmail(e.target.value)} className="mt-0.5 h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-[12.5px]" />
        </label>
        <div className="text-[11.5px] font-semibold text-slate-600">
          ご希望の連絡方法
          <div className="mt-0.5 inline-flex w-full rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label="ご希望の連絡方法">
            {(["sms", "mail"] as ContactChannel[]).map((c) => {
              const Icon = CHANNEL[c].icon;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={prefer === c}
                  onClick={() => setPrefer(c)}
                  className={cx("inline-flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-[12px] font-semibold", prefer === c ? "bg-white text-brand-800 shadow-sm" : "text-slate-500")}
                >
                  <Icon className="size-3.5" />
                  {CHANNEL_LABEL[c]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[12px] text-slate-600">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="size-3.5 accent-brand-700" />
        個人情報の取り扱いに同意する
      </label>
      <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[12px] text-slate-600">
        <input type="checkbox" checked={conflict} onChange={(e) => setConflict(e.target.checked)} className="size-3.5 accent-brand-700" />
        同時予約の競合を再現する（選んだ枠が、確定の直前に別の方の予約で埋まります）
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="lg"
          disabled={!!missing}
          onClick={() => {
            if (!slot) return;
            onBook(bookViaPage(getState(), a.id, slot, { phone: phone.trim(), email: email.trim(), prefer }, { conflict }), `求職者が予約ページで ${slotLabel(slot)} を選択`);
            setSlot(null);
            setConflict(false);
          }}
        >
          <CalendarCheck className="size-4" />
          この日時で予約する
        </Button>
        {missing && <span className="text-[11.5px] text-slate-500">{missing}</span>}
      </div>
    </div>
  );
}

/* ---------------- 求職者：予約後の返信 ---------------- */

function ReplyComposer({ a, onResult }: { a: Applicant; onResult: (r: ProcessResult, label: string) => void }) {
  const state = useDemoState();
  const [channel, setChannel] = useState<ReplyChannel>(a.prefer ?? "sms");
  const [text, setText] = useState("");
  const [conflict, setConflict] = useState(false);
  const booked = !!activeBooking(state, a.id);
  const samples = channel === "rds" ? SAMPLE_RDS : SAMPLE_REPLIES.filter((s) => booked || !s.needsBooking);
  const canUse = (c: ReplyChannel) => c === "rds" || (c === "mail" ? !!a.contact?.email : !!a.contact?.phone);

  const submit = (t: string) => {
    const body = t.trim();
    if (!body) return;
    if (channel === "rds") onResult(receiveRdsNotice(getState(), a.id, body), `RDSで返信：「${body}」`);
    else onResult(processReply(getState(), a.id, body, { conflict, channel }), `${CHANNEL_LABEL[channel]}で返信：「${body}」`);
    setText("");
    setConflict(false);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-bold text-slate-600">返信の経路</span>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label="返信の経路">
          {(["sms", "mail", "rds"] as ReplyChannel[]).map((ch) => {
            const Icon = CHANNEL[ch].icon;
            return (
              <button
                key={ch}
                type="button"
                role="radio"
                aria-checked={channel === ch}
                disabled={!canUse(ch)}
                onClick={() => setChannel(ch)}
                className={cx(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors disabled:opacity-40",
                  channel === ch ? "bg-white text-brand-800 shadow-sm" : "text-slate-500 hover:text-ink",
                )}
              >
                <Icon className="size-3.5" />
                {CHANNEL_LABEL[ch]}
              </button>
            );
          })}
        </div>
        <span className="text-[11.5px] text-slate-500">取り込み：{CHANNEL_HOW[channel].in}</span>
      </div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {samples.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setText(s.text)}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] text-slate-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800"
            title={s.text}
          >
            {s.label}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="flex items-end gap-2"
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(text);
          }}
          rows={2}
          placeholder={channel === "rds" ? "例：予約した日の都合が悪くなりました" : "例：来週の夜なら可能です"}
          className="min-h-[52px] flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
          aria-label={`求職者としての返信（${CHANNEL_LABEL[channel]}）`}
        />
        <Button type="submit" variant="primary" size="lg" disabled={!text.trim()}>
          <Send className="size-4" />
          {CHANNEL_LABEL[channel]}で返信
        </Button>
      </form>
      {channel === "rds" ? (
        <p className="mt-2.5 text-[11.5px] leading-relaxed text-slate-500">RDSで届いた返信は、システムには新着通知だけが届きます。AIは本文を読まず、担当者に知らせて、この方への自動送信を担当者が確認するまで保留します。</p>
      ) : (
        <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[12px] text-slate-600">
          <input type="checkbox" checked={conflict} onChange={(e) => setConflict(e.target.checked)} className="size-3.5 accent-brand-700" />
          同時予約の競合を再現する（日時を指定した変更で、その枠が確定の直前に埋まります）
        </label>
      )}
    </div>
  );
}

/* ---------------- いまの状態 ---------------- */

function CurrentState({ a }: { a: Applicant }) {
  const state = useDemoState();
  const booking = activeBooking(state, a.id);
  const next = a.messages.filter((m) => m.state === "scheduled").sort((x, y) => (x.scheduledFor ?? x.at).localeCompare(y.scheduledFor ?? y.at))[0];
  const held = a.messages.filter((m) => m.state === "held" && m.heldBy === "rds").length;
  return (
    <Card className="p-4">
      <div className="mb-2 text-[12px] font-bold text-slate-500">この求職者のいまの状態</div>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <StatusPill status={a.status} />
        {a.category && <CategoryBadge category={a.category} />}
        {a.confidence !== undefined && <Pill>確信度 {Math.round(a.confidence * 100)}%</Pill>}
        {booking && (
          <Pill tone="emerald">
            {booking.status === "hold" ? "仮押さえ" : "予約"}：{slotLabel(booking.slot)}（{STAFF[booking.staff].name}）
          </Pill>
        )}
        {a.prefer && <Pill>ご希望の連絡方法：{CHANNEL_LABEL[a.prefer]}</Pill>}
        {next && !a.stopped && (
          <Pill tone="sky">
            次の送信：{TEMPLATE_NAMES[next.template ?? ""] ?? "メッセージ"}（{dateTimeLabel(next.scheduledFor ?? next.at)}）
          </Pill>
        )}
        {held > 0 && <Pill tone="amber">担当者の確認まで保留中：{held}件</Pill>}
        {a.stopped && <Pill tone="violet">自動送信を停止中</Pill>}
      </div>
      {a.category && <p className="mt-2 text-[12px] text-slate-500">{CATEGORY[a.category].label}の扱い：{CATEGORY[a.category].handling}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/applicants#${a.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
          求職者の履歴で見る
          <ArrowRight className="size-3.5" />
        </Link>
        <Link href="/calendar" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
          カレンダーで見る
          <ArrowRight className="size-3.5" />
        </Link>
        <Link href="/dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
          KPIで見る
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </Card>
  );
}
