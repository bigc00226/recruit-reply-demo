"use client";

import { Fragment, type Ref } from "react";
import { Bot, CalendarCheck, CircleCheck, Clock, Copy, Hand, Pause, Send } from "lucide-react";
import { CHANNEL_LABEL, TEMPLATE_NAMES } from "@/lib/data";
import { approveMessage } from "@/lib/engine";
import { commit, getState } from "@/lib/store";
import { dateTimeLabel, shortDateTime } from "@/lib/time";
import type { Applicant, Message } from "@/lib/types";
import { Button, ChannelTag, cx } from "@/components/ui";

function isPlaceholder(m: Message) {
  return m.from === "system" && m.text.startsWith("（");
}

function MessageItem({ m, applicant, compact, hideRdsButton }: { m: Message; applicant: Applicant; compact: boolean; hideRdsButton?: boolean }) {
  if (isPlaceholder(m)) {
    return (
      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
        <span className="h-px w-6 bg-slate-200" />
        <Bot className="size-3.5" />
        <span className="tnum">{shortDateTime(m.at)}</span>
        {m.state === "held" ? (
          <span className="text-rose-600">{m.text.replace(/^（|）$/g, "")}</span>
        ) : (
          <span>{m.template ? `${CHANNEL_LABEL[m.channel]}で ${m.template} ${TEMPLATE_NAMES[m.template]}を送信` : m.text}</span>
        )}
        <span className="h-px w-6 bg-slate-200" />
      </div>
    );
  }
  if (m.channel === "web" && m.from === "applicant") {
    return (
      <div className="flex items-center justify-center gap-1.5 text-[11px] text-sky-800">
        <span className="h-px w-6 bg-sky-200" />
        <CalendarCheck className="size-3.5" />
        <span className="tnum">{shortDateTime(m.at)}</span>
        <span>{m.text}</span>
        <span className="h-px w-6 bg-sky-200" />
      </div>
    );
  }
  const mine = m.from === "applicant";
  return (
    <div className={cx("flex", mine ? "justify-end" : "justify-start")}>
      <div className={cx("max-w-[88%]", compact && "max-w-full")}>
        <div className={cx("mb-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500", mine && "justify-end")}>
          {!mine && (
            <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
              {m.from === "staff" ? <Hand className="size-3.5" /> : <Bot className="size-3.5 text-brand-600" />}
              {m.from === "staff" ? (m.channel === "rds" ? "担当者がRDSで送信（自動で用意した定型文）" : "担当者") : m.channel === "rds" ? "自動で用意（担当者がRDSで送信）" : "自動対応"}
            </span>
          )}
          {mine && <span className="font-semibold text-slate-600">{applicant.name}</span>}
          <ChannelTag channel={m.channel} />
          <span className="tnum">{m.state === "scheduled" ? `${dateTimeLabel(m.scheduledFor ?? m.at)} 送信予定` : shortDateTime(m.at)}</span>
        </div>
        <div
          className={cx(
            "whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
            mine ? "rounded-tr-sm bg-brand-700 text-white" : "rounded-tl-sm border bg-white text-ink",
            !mine && m.state === "pending" && "border-amber-300 bg-amber-50/60",
            !mine && m.state === "scheduled" && "border-dashed border-slate-300 bg-slate-50 text-slate-600",
            !mine && m.state === "held" && !m.heldBy && "border-dashed border-rose-300 bg-rose-50/50 text-slate-500 line-through decoration-rose-300",
            !mine && m.state === "held" && m.heldBy === "rds" && "border-dashed border-amber-300 bg-amber-50/40 text-slate-600",
            !mine && (m.state === "sent" || !m.state) && "border-slate-200",
          )}
        >
          {m.text}
        </div>
        {mine && m.inRds && (
          <p className="mt-1 text-right text-[11px] text-slate-400">RDSの中のメッセージです。システムには新着通知だけが届き、本文は担当者がRDSで読みます</p>
        )}
        {!mine && (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
            {m.template && <span className="text-slate-400">定型文 {m.template}：{TEMPLATE_NAMES[m.template]}</span>}
            {m.state === "sent" && (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CircleCheck className="size-3.5" />
                送信済み
              </span>
            )}
            {m.state === "scheduled" && (
              <span className="inline-flex items-center gap-1 text-slate-600">
                <Clock className="size-3.5" />
                送信予約
              </span>
            )}
            {m.state === "held" && m.heldBy === "rds" && (
              <span className="inline-flex items-center gap-1 text-amber-800">
                <Pause className="size-3.5" />
                RDSの新着を担当者が確認するまで保留
              </span>
            )}
            {m.state === "held" && !m.heldBy && <span className="text-rose-600">停止条件により送信を取りやめ</span>}
            {m.state === "pending" && m.channel !== "rds" && (
              <>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                  <Hand className="size-3.5" />
                  担当者の承認待ち
                </span>
                <Button size="sm" variant="primary" className="h-7" onClick={() => commit(approveMessage(getState(), applicant.id, m.id))}>
                  <Send className="size-3.5" />
                  承認して送信
                </Button>
              </>
            )}
            {m.state === "pending" && m.channel === "rds" && (
              <>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                  <Hand className="size-3.5" />
                  担当者がRDSで送信（約30秒）
                </span>
                {!hideRdsButton && (
                  <Button
                    size="sm"
                    variant="primary"
                    className="h-7"
                    onClick={() => {
                      void navigator.clipboard?.writeText(m.text).catch(() => {});
                      commit(approveMessage(getState(), applicant.id, m.id));
                    }}
                  >
                    <Copy className="size-3.5" />
                    コピーしてRDSで送信した
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function MessageList({
  applicant,
  compact = false,
  endRef,
  hideRdsButton,
}: {
  applicant: Applicant;
  compact?: boolean;
  endRef?: Ref<HTMLDivElement>;
  hideRdsButton?: boolean;
}) {
  const msgs = [...applicant.messages].sort((a, b) => a.at.localeCompare(b.at));
  // スクロールの目印は「送信予定」より前の、最後に実際にやり取りしたメッセージの直後に置く
  const lastDone = msgs.reduce((idx, m, i) => (m.state === "scheduled" ? idx : i), -1);
  return (
    <div className="space-y-3">
      {msgs.map((m, i) => (
        <Fragment key={m.id}>
          <MessageItem m={m} applicant={applicant} compact={compact} hideRdsButton={hideRdsButton} />
          {i === lastDone && endRef && <div ref={endRef} />}
        </Fragment>
      ))}
    </div>
  );
}
