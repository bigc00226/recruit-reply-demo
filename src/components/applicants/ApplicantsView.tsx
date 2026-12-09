"use client";

import { useMemo, useState } from "react";
import { Ban, CircleCheck, OctagonX, Pencil, Play, RefreshCw, Search, ShieldAlert, X } from "lucide-react";
import { CATEGORY, CATEGORY_ORDER, CHANNEL_LABEL, STAFF, TEMPLATE_NAMES } from "@/lib/data";
import { activeBooking, correctCategory, markResolved, pendingRds, resolveRdsCheck, toggleStop } from "@/lib/engine";
import { commit, getState, useDemoState } from "@/lib/store";
import { dateTimeLabel, shortDateTime, slotLabel } from "@/lib/time";
import type { Applicant, ApplicantStatus, Category, Channel, DemoState } from "@/lib/types";
import { setHash, useHash } from "@/lib/useHash";
import { MessageList } from "@/components/messages/MessageList";
import { Button, Card, CategoryBadge, Note, PageHeader, Pill, StatusPill, cx } from "@/components/ui";

/** やり取りのあった経路（RDS・予約ページ・メール・SMS）。どの経路のやり取りも同じ方の履歴にまとまっている */
function channelsOf(a: Applicant): string {
  return (["rds", "web", "mail", "sms"] as Channel[])
    .filter((c) => a.messages.some((m) => m.channel === c && m.state !== "held" && m.state !== "scheduled"))
    .map((c) => CHANNEL_LABEL[c])
    .join("・");
}

const TABS: { id: string; label: string; match: (a: Applicant) => boolean }[] = [
  { id: "all", label: "すべて", match: () => true },
  { id: "attention", label: "担当者の対応待ち", match: (a) => a.status === "rds" || a.status === "review" || a.status === "approval" },
  { id: "invited", label: "予約待ち", match: (a) => a.status === "invited" || a.status === "proposed" },
  { id: "booked", label: "面談予約済み", match: (a) => a.status === "booked" },
  { id: "waiting", label: "保留（時期未定）", match: (a) => a.status === "waiting" },
  { id: "closed", label: "実施・決定・停止", match: (a) => ["done", "hired", "stopped"].includes(a.status) },
];

export function nextAction(s: DemoState, a: Applicant): string {
  const b = a.bookingId ? s.bookings.find((x) => x.id === a.bookingId) : undefined;
  const p = pendingRds(a);
  const map: Record<ApplicantStatus, () => string> = {
    rds: () => (p ? `RDSで「${TEMPLATE_NAMES[p.template ?? ""] ?? "定型文"}」を送る（約30秒）` : "RDSで届いた返信を確認して選ぶ"),
    invited: () => "求職者の予約待ち（追客はしない）",
    review: () => "担当者が内容を確認",
    approval: () => "送信内容の承認",
    proposed: () => (a.stopped ? "自動対応を停止中" : "返信待ち（追客はしない）"),
    booked: () => (b ? `面談 ${slotLabel(b.slot)}` : "面談"),
    waiting: () => "こちらからは連絡しない",
    done: () => "選考の結果を登録",
    hired: () => "—",
    stopped: () => "送信しない",
  };
  return map[a.status]();
}

function lastAt(a: Applicant) {
  return a.messages.reduce((m, x) => (x.at > m && x.state !== "scheduled" ? x.at : m), a.receivedAt);
}

export function ApplicantsView() {
  const s = useDemoState();
  const hash = useHash();
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const t = TABS.find((x) => x.id === tab)!;
    return [...s.applicants]
      .filter(t.match)
      .filter((a) => !q || `${a.name}${a.job}`.includes(q))
      .sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
  }, [s.applicants, tab, q]);

  const selected = s.applicants.find((a) => a.id === hash);

  return (
    <div>
      <PageHeader
        eyebrow="管理画面"
        title="求職者・対応履歴"
        description="RDS・予約ページ・メール・SMSのやり取りを、求職者ごとにひとつの履歴で一覧できます。行を開くと、全履歴とAIの判断理由が見られ、RDSの新着への対応・分類の修正・自動対応の停止・送信の承認をその場で行えます。"
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-lg bg-white p-1 ring-1 ring-slate-200">
          {TABS.map((t) => {
            const n = s.applicants.filter(t.match).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cx("rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors", tab === t.id ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100")}
              >
                {t.label}
                <span className={cx("ml-1.5 tnum", tab === t.id ? "text-brand-100" : "text-slate-400")}>{n}</span>
              </button>
            );
          })}
        </div>
        <label className="relative ml-auto">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="名前・求人で絞り込み"
            className="h-9 w-56 rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-[13px] outline-none focus:border-brand-500"
          />
        </label>
      </div>

      <div className={cx("grid gap-5", selected && "2xl:grid-cols-[minmax(0,1fr)_minmax(0,560px)]")}>
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] text-slate-500">
                  <th className="px-4 py-2.5 font-semibold">応募者</th>
                  <th className="px-3 py-2.5 font-semibold">分類（AI）</th>
                  <th className="px-3 py-2.5 font-semibold">状態</th>
                  <th className="px-3 py-2.5 font-semibold">担当</th>
                  <th className="px-3 py-2.5 font-semibold">次のアクション</th>
                  <th className="px-4 py-2.5 text-right font-semibold">最終更新</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => setHash(a.id)}
                    className={cx("cursor-pointer border-b border-slate-50 transition-colors last:border-0 hover:bg-brand-50/40", hash === a.id && "bg-brand-50/70")}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5 font-semibold text-ink">
                        {a.name}
                        {a.isTrial && <Pill tone="brand">体験</Pill>}
                        {a.sensitive && <ShieldAlert className="size-3.5 text-amber-600" aria-label="配慮が必要な情報あり" />}
                      </div>
                      <div className="text-[11.5px] text-slate-500">
                        {channelsOf(a)}｜{a.job}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <CategoryBadge category={a.category} size="sm" />
                      {a.confidence !== undefined && <div className="mt-0.5 text-[11px] text-slate-400 tnum">確信度 {Math.round(a.confidence * 100)}%</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusPill status={a.status} />
                      {a.stopped && a.status !== "stopped" && <div className="mt-0.5 text-[11px] text-violet-700">自動対応を停止中</div>}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{a.staff ? STAFF[a.staff].name : "—"}</td>
                    <td className="px-3 py-2.5 text-[12.5px] text-slate-600">{nextAction(s, a)}</td>
                    <td className="px-4 py-2.5 text-right text-[12px] text-slate-500 tnum">{shortDateTime(lastAt(a))}</td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                      該当する応募者はいません
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {selected && <Detail a={selected} s={s} />}
      </div>
    </div>
  );
}

function Detail({ a, s }: { a: Applicant; s: DemoState }) {
  const [editing, setEditing] = useState(false);
  const b = a.bookingId ? s.bookings.find((x) => x.id === a.bookingId) : undefined;
  const planned = a.messages
    .filter((m) => m.state === "scheduled" || m.state === "held")
    .sort((x, y) => (x.scheduledFor ?? x.at).localeCompare(y.scheduledFor ?? y.at));
  const rdsCheck = a.status === "rds" && !pendingRds(a);
  const corrections = s.corrections.filter((c) => c.applicantId === a.id);

  return (
    <Card className="h-fit animate-fade-up 2xl:sticky 2xl:top-20">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-ink">{a.name}</h2>
            <StatusPill status={a.status} />
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {a.job}｜最初の返信 {dateTimeLabel(a.receivedAt)}
            {a.contact?.rdsId && `｜RDS会員ID ${a.contact.rdsId}`}
            {a.scoutBy && `｜スカウト送信 ${STAFF[a.scoutBy].name}`}
            {a.prefer && `｜ご希望の連絡方法 ${CHANNEL_LABEL[a.prefer]}`}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">やり取りの経路：{channelsOf(a)}（同じ方として、ひとつの履歴にまとめています）</p>
        </div>
        <button type="button" onClick={() => setHash("")} className="text-slate-400 hover:text-slate-600" aria-label="閉じる">
          <X className="size-5" />
        </button>
      </div>

      <div className="space-y-4 px-5 py-4">
        {/* AIの判断 */}
        <div className="rounded-lg border border-slate-200 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-slate-500">AIの判断</span>
            {a.category && (
              <button type="button" onClick={() => setEditing((v) => !v)} className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700 hover:underline">
                <Pencil className="size-3.5" />
                分類を修正
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <CategoryBadge category={a.category} />
            {a.confidence !== undefined && <Pill>確信度 {Math.round(a.confidence * 100)}%</Pill>}
          </div>
          {a.reason && <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">根拠：{a.reason}</p>}
          {a.sensitive && (
            <p className="mt-1.5 flex items-start gap-1.5 text-[12px] leading-relaxed text-amber-800">
              <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
              健康に関する記載があります。AIはこの情報を面談可否の判断に使いません。
            </p>
          )}
          {editing && a.category && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {CATEGORY_ORDER.map((c: Category) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    commit(correctCategory(getState(), a.id, c));
                    setEditing(false);
                  }}
                  className={cx("rounded-full border px-2.5 py-1 text-[11.5px]", c === a.category ? "border-brand-500 bg-brand-50 font-bold text-brand-800" : "border-slate-200 hover:bg-slate-50")}
                >
                  {CATEGORY[c].label}
                </button>
              ))}
              <p className="w-full text-[11px] text-slate-500">修正した内容は記録し、定期的に見直して分類の基準と文面の改善に使います。</p>
            </div>
          )}
          {corrections.map((c, i) => (
            <p key={i} className="mt-1.5 text-[11.5px] text-slate-500">
              {shortDateTime(c.at)} 担当者が修正：{CATEGORY[c.before].label} → {CATEGORY[c.after].label}
            </p>
          ))}
        </div>

        {rdsCheck && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5">
            <div className="text-[12px] font-bold text-amber-900">RDSに新しい返信があります。RDSで内容を読んで、対応を選んでください</div>
            <p className="mt-1 text-[11.5px] text-slate-600">選ぶまでの間、この方への自動送信は保留しています。</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => commit(resolveRdsCheck(getState(), a.id, "continue").state)}>
                <CircleCheck className="size-3.5 text-emerald-600" />
                予定どおり進める
              </Button>
              <Button size="sm" onClick={() => commit(resolveRdsCheck(getState(), a.id, "reschedule").state)}>
                <RefreshCw className="size-3.5 text-brand-600" />
                日程を変える
              </Button>
              <Button size="sm" onClick={() => commit(resolveRdsCheck(getState(), a.id, "stop").state)}>
                <OctagonX className="size-3.5 text-violet-600" />
                辞退・停止
              </Button>
            </div>
          </div>
        )}

        {/* 操作 */}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={a.stopped ? "primary" : "secondary"} onClick={() => commit(toggleStop(getState(), a.id))}>
            {a.stopped ? <Play className="size-3.5" /> : <Ban className="size-3.5" />}
            {a.stopped ? "自動対応を再開" : "自動対応を停止"}
          </Button>
          {a.status === "review" && (
            <Button size="sm" onClick={() => commit(markResolved(getState(), a.id))}>
              <CircleCheck className="size-3.5" />
              担当者が対応済みにする
            </Button>
          )}
        </div>

        {b && (
          <Note tone={b.status === "canceled" ? "slate" : "brand"}>
            面談：<b>{slotLabel(b.slot)}</b>（担当 {STAFF[b.staff].name}）
            {b.status === "hold" && "｜承認待ちの仮押さえ"}
            {b.status === "done" && "｜実施済み"}
            {b.status === "canceled" && "｜キャンセル"}
            <br />
            <span className="text-[12px] text-slate-500">参加URL：{b.url}</span>
          </Note>
        )}

        {/* 予定している送信（追客はしない。前日のご案内だけ） */}
        <div>
          <div className="mb-1.5 text-[12px] font-bold text-slate-500">予定している送信</div>
          {planned.length ? (
            <ol className="space-y-1">
              {planned.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-[12px]">
                  <span className={cx("size-2 rounded-full", m.state === "scheduled" ? "bg-sky-500" : m.heldBy ? "bg-amber-500" : "bg-rose-400")} />
                  <span className="w-24 tnum text-slate-500">{shortDateTime(m.scheduledFor ?? m.at)}</span>
                  <span className="text-slate-700">{TEMPLATE_NAMES[m.template ?? ""] ?? "メッセージ"}</span>
                  <span className="ml-auto text-[11px] text-slate-400">
                    {m.state === "scheduled" ? `${CHANNEL_LABEL[m.channel]}で送信予定` : m.heldBy ? "担当者の確認まで保留" : "送らない（停止条件）"}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[12px] text-slate-400">{activeBooking(s, a.id) ? "なし" : "なし（未返信・未予約の方への追客は行いません）"}</p>
          )}
        </div>

        <div>
          <div className="mb-2 text-[12px] font-bold text-slate-500">やり取りの履歴</div>
          <div className="max-h-[520px] overflow-y-auto rounded-lg bg-slate-50/70 p-3">
            <MessageList applicant={a} compact />
          </div>
        </div>
      </div>
    </Card>
  );
}
