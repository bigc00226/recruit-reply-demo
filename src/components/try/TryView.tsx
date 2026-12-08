"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  CirclePause,
  Info,
  Moon,
  OctagonX,
  Plus,
  Send,
  Sparkles,
  Sun,
  UserRound,
  Zap,
} from "lucide-react";
import { CATEGORY, CHANNEL_HOW, CHANNEL_LABEL, RULE_LABEL, SAMPLE_REPLIES, STAFF } from "@/lib/data";
import { createTrialApplicant, processReply, type Outcome, type Step } from "@/lib/engine";
import { commit, getState, useDemoState } from "@/lib/store";
import { dateTimeLabel, hourOf, inQuiet, slotLabel, weekday } from "@/lib/time";
import type { Channel } from "@/lib/types";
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

export function TryView() {
  const state = useDemoState();
  const trials = state.applicants.filter((a) => a.isTrial);
  const [selected, setSelected] = useState<string | null>(null);
  const current = trials.find((a) => a.id === selected) ?? trials[0];
  const [text, setText] = useState("");
  const [conflict, setConflict] = useState(false);
  const [channel, setChannel] = useState<Channel>("sms");
  const [result, setResult] = useState<{ steps: Step[]; outcome: Outcome; text: string } | null>(null);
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
  const booking = current?.bookingId ? state.bookings.find((b) => b.id === current.bookingId && (b.status === "booked" || b.status === "hold")) : undefined;

  const samples = useMemo(() => {
    const list = [...SAMPLE_REPLIES];
    if (booking) list.unshift({ label: "予約の変更", text: "すみません、急用で行けなくなりました。別の日に変更できますか", expect: "interview" });
    return list;
  }, [booking]);

  const start = () => {
    const [next, id] = createTrialApplicant(getState());
    commit(next);
    setSelected(id);
    setResult(null);
    setText("");
  };

  const submit = (t: string) => {
    if (!current || !t.trim()) return;
    const r = processReply(getState(), current.id, t.trim(), { conflict, channel });
    commit(r.state);
    setResult({ steps: r.steps, outcome: r.outcome, text: t.trim() });
    setRevealed(0);
    setText("");
    setConflict(false);
  };

  return (
    <div>
      <PageHeader
        eyebrow="体験"
        title="求職者になって返信してみる"
        description="RDSで返信し、メールで候補日時を受け取った求職者として、自由に返信してください。返信の経路（SMS・メール・RDS）を選べます。右側に、システムが返信を受け取ってから送信するまでの判断が1段階ずつ表示されます。"
        actions={
          <Button variant="primary" onClick={start}>
            <Plus className="size-4" />
            新しい応募者で試す
          </Button>
        }
      />

      {!current ? (
        <Card className="mx-auto max-w-2xl p-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <Sparkles className="size-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-ink">体験用の応募者を用意します</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-slate-600">
            RDSのスカウトに「話を聞いてみたい」と返信した架空の応募者に、システムがメールで候補日時を3つ提示したところから始まります。返信はSMS・メール・RDSのどれからでも試せます。
          </p>
          <Button variant="primary" size="lg" className="mt-5" onClick={start}>
            <Zap className="size-4" />
            体験を始める
          </Button>
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          {/* 左：やり取り */}
          <div className="space-y-4">
            <Card>
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
                <UserRound className="size-4 text-slate-400" />
                <span className="text-sm font-bold text-ink">{current.name}</span>
                <span className="text-xs text-slate-500">{current.job}｜連絡先：RDS・メール・SMS</span>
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
              <div ref={chatBox} className="relative max-h-[440px] overflow-y-auto bg-slate-50/60 px-4 py-4">
                <MessageList applicant={current} endRef={chatEnd} />
              </div>
              <div className="border-t border-slate-100 p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-bold text-slate-600">返信の経路</span>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label="返信の経路">
                    {(["sms", "mail", "rds"] as Channel[]).map((ch) => {
                      const Icon = CHANNEL[ch].icon;
                      return (
                        <button
                          key={ch}
                          type="button"
                          role="radio"
                          aria-checked={channel === ch}
                          onClick={() => setChannel(ch)}
                          className={cx(
                            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors",
                            channel === ch ? "bg-white text-brand-800 shadow-sm" : "text-slate-500 hover:text-ink",
                          )}
                        >
                          <Icon className="size-3.5" />
                          {CHANNEL_LABEL[ch]}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11.5px] text-slate-500">取り込み：{CHANNEL_HOW[channel].in}／返信：{CHANNEL_HOW[channel].out}</span>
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
                    placeholder="例：来週の夜なら可能です"
                    className="min-h-[52px] flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                    aria-label={`求職者としての返信（${CHANNEL_LABEL[channel]}）`}
                  />
                  <Button type="submit" variant="primary" size="lg" disabled={!text.trim()}>
                    <Send className="size-4" />
                    {CHANNEL_LABEL[channel]}で返信
                  </Button>
                </form>
                <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[12px] text-slate-600">
                  <input type="checkbox" checked={conflict} onChange={(e) => setConflict(e.target.checked)} className="size-3.5 accent-brand-700" />
                  同時予約の競合を再現する（選んだ枠が、確定の直前に別の方の予約で埋まります）
                </label>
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
                  ルールを変える
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
              {night && (
                <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                  いまは深夜です。メールとSMSで届いた返信には、その場ですぐ返信します（こちらから始める追客やリマインドのSMSは{state.settings.smsQuietEnd}時まで待ちます）。RDSの返信は、担当者が朝に取り込みます。右上の時刻から「平日の日中」に戻せます。
                </p>
              )}
              {!night && (
                <p className="mt-2 text-[12px] leading-relaxed text-slate-500">右上の時刻を「平日の深夜」に切り替えると、担当者がいない時間の自動対応を試せます。</p>
              )}
            </Card>
          </div>

          {/* 右：判断の流れ */}
          <div className="space-y-4">
            <Card>
              <CardHeader
                icon={<Sparkles className="size-4.5" />}
                title="システムの判断"
                sub={result ? <>返信：「{result.text}」</> : "返信すると、ここに処理の流れが表示されます。"}
              />
              {!result ? (
                <div className="space-y-2 px-5 py-5 text-[13px] text-slate-500">
                  {["返信を受信（SMS・メール・RDS）", "同じ求職者を特定して履歴をひとつに", "すべての経路の追客をいったん停止", "個人情報を伏せてAIへ渡す", "意向を分類", "自動で進めてよいかを判断", "日時を読み取り", "空き枠を再確認して確保", "送信前の安全確認", "送信・予約確定"].map((t, i) => (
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

            <Card className="p-4">
              <div className="mb-2 text-[12px] font-bold text-slate-500">この応募者のいまの状態</div>
              <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                <CategoryBadge category={current.category} />
                {current.confidence !== undefined && <Pill>確信度 {Math.round(current.confidence * 100)}%</Pill>}
                <Pill tone="brand">ルール：{current.category ? RULE_LABEL[state.settings.mode === "trial" ? "approve" : state.settings.rules[current.category]] : "—"}</Pill>
                {booking && (
                  <Pill tone="emerald">
                    {booking.status === "hold" ? "仮押さえ" : "予約"}：{slotLabel(booking.slot)}（{STAFF[booking.staff].name}）
                  </Pill>
                )}
                {current.waitUntil && <Pill>時期待ち：{current.waitUntil.replace(/^(\d+)-(\d+)-(\d+)$/, (_, y, m, d) => `${y}/${Number(m)}/${Number(d)}`)}にお知らせ</Pill>}
                {current.followNext && !current.stopped && <Pill tone="sky">次の追客：{dateTimeLabel(current.followNext)}</Pill>}
                {current.stopped && <Pill tone="violet">自動対応を停止中</Pill>}
              </div>
              {current.category && <p className="mt-2 text-[12px] text-slate-500">{CATEGORY[current.category].label}の扱い：{CATEGORY[current.category].handling}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/applicants#${current.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                  応募者の履歴で見る
                  <ArrowRight className="size-3.5" />
                </Link>
                <Link href="/calendar" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                  カレンダーで見る
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </Card>

            <Note tone="slate" icon={<Info className="size-4" />}>
              このデモでは、AIの判定をブラウザ内の簡易ルールで再現しています。本番では生成AIが読み取るため、言い回しの違いや誤字にも対応できます。判定に自信がない返信は、本番でも必ず担当者に回します。
            </Note>
          </div>
        </div>
      )}
    </div>
  );
}
