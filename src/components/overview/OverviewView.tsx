import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CalendarCheck2,
  CircleCheck,
  Cog,
  HeartHandshake,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { ButtonLink, Card, CardHeader, Note, cx } from "@/components/ui";

type Level = "auto" | "semi" | "manual" | "depends";

const LEVEL: Record<Level, { label: string; cls: string }> = {
  auto: { label: "完全自動", cls: "bg-brand-700 text-white" },
  depends: { label: "調査で確定", cls: "bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-300" },
  semi: { label: "半自動", cls: "bg-sky-100 text-sky-900 ring-1 ring-inset ring-sky-300" },
  manual: { label: "手動", cls: "bg-slate-200 text-slate-700" },
};

const SCOPE: { step: string; level: Level; how: string; demo?: { href: string; label: string } }[] = [
  {
    step: "応募者情報・返信情報の取得（RDS・メール・SMS）",
    level: "semi",
    how: "メール・SMSは自動で取り込み。RDSは利用約款で自動巡回プログラム（RPAを含む）が禁止されているため、担当者が返信を管理画面に貼り付ける半自動です。RDSの新着を通知メールで知らせられるかは調査で確認します。",
    demo: { href: "/try", label: "返信を試す" },
  },
  {
    step: "経路が違う返信の同一人物判定・履歴の一元管理",
    level: "auto",
    how: "電話番号・メールアドレス・RDSの会員IDで同じ求職者を特定し、どの経路のやり取りもひとつの履歴にまとめます。一致しない場合は担当者が確認します。",
    demo: { href: "/applicants", label: "応募者・対応履歴" },
  },
  { step: "AIによるメッセージ内容の分析・分類", level: "auto", how: "6つに分類。確信度が基準未満のもの・健康に関する記載・苦情は自動送信せず担当者へ。", demo: { href: "/try", label: "返信を試す" } },
  { step: "初回連絡の自動送信", level: "auto", how: "メール・SMSは完全自動。RDSの初回スカウトはRDSの機能（自動スカウトを含む）で送り、RDSでの返信文はシステムが用意して担当者が貼り付けます。" },
  { step: "面談候補日時の自動提示", level: "auto", how: "担当者のカレンダーの空き枠から、日・時間帯をばらして3つ提示。", demo: { href: "/calendar", label: "面談カレンダー" } },
  { step: "求職者からの返信内容の読み取り", level: "auto", how: "「②で」「来週の夜なら」「木曜12時」などを読み取り、あいまいなら条件に合う候補を再提示。", demo: { href: "/try", label: "返信を試す" } },
  { step: "カレンダーへの自動予約", level: "auto", how: "確定の直前に空き枠を再確認して確保（二重予約の防止）。面談URLの発行まで自動。" },
  { step: "未返信者への自動追客", level: "auto", how: "24時間・48時間・72時間・6日後。送る直前に、RDS・メール・SMSのどの経路にも返信・辞退・予約・苦情がないかを確認します。最後に連絡した経路だけで送り、同じ内容を複数の経路に重ねません。", demo: { href: "/rules", label: "自動化のルール" } },
  { step: "面談前のリマインド", level: "auto", how: "前日のメールと当日のSMSを、内容を変えて1回ずつ。こちらから送るSMSは夜間を避け、朝まで待ってから送ります。" },
  { step: "キャンセル時の日程再調整", level: "semi", how: "キャンセルの連絡には自動で再調整を案内。無断欠席は担当者が確認してから連絡します。" },
  { step: "対応履歴・進捗管理", level: "auto", how: "すべての送受信と判断理由を自動で記録。担当者はいつでも修正・停止できます。", demo: { href: "/applicants", label: "応募者・対応履歴" } },
  { step: "KPIの自動集計・可視化", level: "semi", how: "返信〜面談実施までは自動集計。決定（成約）の情報と集客費用だけは担当者の入力が必要です。", demo: { href: "/dashboard", label: "管理画面・KPI" } },
];

const MANUAL = [
  "苦情・個別相談・判断できない返信への対応（AIは自動送信しません）",
  "資料に根拠のない質問（求人ごとの給与・休日など）への回答",
  "面談・求人紹介・キャリア支援そのもの",
  "無断欠席の方への連絡の判断",
  "決定（成約）の登録と、月ごとの集客費用の入力",
  "担当者の予定をカレンダーに入れておくこと",
  "RDSの返信の取り込み（貼り付け）と、用意された返信文のRDSへの貼り付け・送信",
];

export function OverviewView() {
  return (
    <div className="space-y-8">
      {/* ヒーロー */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-[#14233a] px-6 py-8 text-white sm:px-10 sm:py-10">
        <div className="max-w-3xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100">
            <Moon className="size-3.5" />
            担当者がいない夜間・休日も、返信から面談予約まで
          </div>
          <h1 className="text-[26px] font-bold leading-snug tracking-tight sm:text-[32px]">
            返信が届いた瞬間に、
            <br className="hidden sm:block" />
            候補日時が届く仕組みを。
          </h1>
          <p className="mt-4 text-[14px] leading-relaxed text-brand-100">
            RDS・メール・SMSのどの経路から届いた返信も同じ求職者の履歴にまとめ、AIが仕分けます。面談希望の方には空き枠から候補日時を提示し、返信の読み取り・予約・追客・リマインド・KPIの集計までを自動で行います。
            苦情や個別の相談、健康に関わる内容など、人が判断すべきものだけを担当者に回します。
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <ButtonLink href="/try" size="lg" className="bg-white text-brand-900 hover:bg-brand-50">
              <MessageSquareText className="size-4" />
              求職者になって返信してみる
              <ArrowRight className="size-4" />
            </ButtonLink>
            <ButtonLink href="/dashboard" size="lg" className="bg-white/10 text-white ring-1 ring-inset ring-white/25 hover:bg-white/20">
              <LayoutDashboard className="size-4" />
              管理画面を見る
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* 目的 */}
      <section>
        <h2 className="mb-3 text-[15px] font-bold text-ink">この仕組みで目指すこと</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["対応スピード", "返信から初回連絡まで数分。夜間・休日も止まりません"],
            ["取りこぼし・離脱の防止", "未返信者への追客と、停止希望の確実な尊重"],
            ["面談獲得率・実施率", "番号を返すだけで予約。前日・当日のご案内で欠席を防ぐ"],
            ["担当者の工数削減", "確認・連絡・日程調整の手作業を、要確認の数件だけに"],
            ["成約数・売上", "媒体別の面談獲得単価・決定獲得単価で集客費用を判断"],
          ].map(([t, d]) => (
            <Card key={t} className="p-4">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-brand-800">
                <CircleCheck className="size-4" />
                {t}
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-600">{d}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* 役割分担 */}
      <section>
        <h2 className="mb-1 text-[15px] font-bold text-ink">安全に自動化するための役割分担</h2>
        <p className="mb-3 text-xs text-slate-500">
          夜間・休日に自動で送る文面は、AIがその場で作文するのではなく、あらかじめ承認いただいた定型文に日時やURLを差し込む形にします。AIの役割は「読む」ことに絞るため、誤った情報を送るおそれがありません。
        </p>
        <div className="grid gap-3 lg:grid-cols-3">
          {[
            {
              icon: Bot,
              title: "AIがすること",
              tone: "border-brand-200 bg-brand-50/60",
              items: ["返信の意向を6つに分類（確信度つき）", "「来週の夜」などの日時を読み取る", "資料に根拠がある質問だけ回答案を作る", "AIに渡す前に氏名・電話番号などを伏せる"],
            },
            {
              icon: Cog,
              title: "決まった仕組みがすること",
              tone: "border-sky-200 bg-sky-50/60",
              items: ["承認済みの定型文で送信", "どの経路の返信でも、すべての経路の追客を止める", "空き枠を再確認して確保（二重予約の防止）", "送信の直前に停止条件を確認", "こちらから送るSMSは夜間を避ける"],
            },
            {
              icon: UserRound,
              title: "人がすること",
              tone: "border-amber-200 bg-amber-50/60",
              items: ["苦情・個別相談・判断できない返信", "健康に関する記載がある方への対応", "根拠のない質問（給与・休日など）への回答", "面談・求人紹介・キャリア支援"],
            },
          ].map((c) => (
            <div key={c.title} className={cx("rounded-xl border p-4", c.tone)}>
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <c.icon className="size-4.5" />
                {c.title}
              </div>
              <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-slate-700">
                {c.items.map((i) => (
                  <li key={i} className="flex gap-1.5">
                    <span className="mt-[7px] size-1 shrink-0 rounded-full bg-slate-400" />
                    {i}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* 自動化の範囲 */}
      <section>
        <Card>
          <CardHeader
            icon={<ShieldCheck className="size-4.5" />}
            title="工程ごとの自動化の範囲（現時点の想定）"
            sub="RDSの規約、いまのSMSの送信方法、メールの環境を第1段階で確認してから確定します。"
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                  <th className="px-5 py-2.5 font-semibold">工程</th>
                  <th className="px-3 py-2.5 font-semibold">自動化</th>
                  <th className="px-3 py-2.5 font-semibold">内容</th>
                  <th className="px-5 py-2.5 font-semibold">デモ</th>
                </tr>
              </thead>
              <tbody>
                {SCOPE.map((r) => (
                  <tr key={r.step} className="border-b border-slate-50 align-top last:border-0">
                    <td className="px-5 py-3 font-semibold text-ink">{r.step}</td>
                    <td className="px-3 py-3">
                      <span className={cx("inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold", LEVEL[r.level].cls)}>{LEVEL[r.level].label}</span>
                    </td>
                    <td className="px-3 py-3 leading-relaxed text-slate-600">{r.how}</td>
                    <td className="px-5 py-3">
                      {r.demo && (
                        <Link href={r.demo.href} className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-brand-700 hover:underline">
                          {r.demo.label}
                          <ArrowRight className="size-3.5" />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<UserRound className="size-4.5" />} title="導入後も担当者に残る作業" sub="自動化しないほうがよいもの・人にしかできないものです。" />
          <ul className="space-y-2 px-5 py-4 text-[13px] leading-relaxed text-slate-700">
            {MANUAL.map((m) => (
              <li key={m} className="flex gap-2">
                <span className="mt-[8px] size-1.5 shrink-0 rounded-full bg-amber-500" />
                {m}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader icon={<CalendarCheck2 className="size-4.5" />} title="経路ごとの自動化" sub="規約で許可された方法だけを使います。無断のスクレイピングや画面の自動操作は行いません。" />
          <div className="space-y-2.5 px-5 py-4 text-[13px]">
            {[
              ["メール", "いまお使いのメールアドレスのまま、受信・送信とも自動（Google Workspace・Microsoft 365などと連携）", "auto"],
              ["SMS", "API連携ができるSMS配信サービスなら、受信・送信とも自動。いまの番号を続けて使えるかは、現在の送信方法によって決まります", "depends"],
              ["RDS", "取り込みと送信は担当者の貼り付け操作。分類・日程の確保・返信文の作成は自動。初回スカウトに連絡先やURLを書けないルールにも合わせます", "semi"],
            ].map(([k, v, l]) => (
              <div key={k} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{k}</span>
                  <span className={cx("shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold", LEVEL[l as Level].cls)}>{LEVEL[l as Level].label}</span>
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600">{v}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <Note icon={<HeartHandshake className="size-4" />}>
        AIが体調や病気などの情報から面談や採用の可否を判断することはありません。どの経路で停止を希望された場合も、お礼の1通を最後に、RDS・メール・SMSのすべてで送信を止めます。
      </Note>

      <section>
        <h2 className="mb-3 text-[15px] font-bold text-ink">このデモで試せること</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: "/try", icon: MessageSquareText, t: "返信を試す", d: "SMS・メール・RDSのどこから返信しても、同じ方として続きから対応し、ほかの経路の追客を止める動きを確認できます。" },
            { href: "/rules", icon: SlidersHorizontal, t: "夜間・休日の自動対応", d: "右上の時刻を「平日の深夜」に切り替えると、担当者がいない時間の自動対応を確認できます。" },
            { href: "/dashboard", icon: LayoutDashboard, t: "管理画面・KPI", d: "要確認の件数、面談予約率・実施率、媒体別の面談獲得単価・決定獲得単価を一画面で。" },
          ].map((c) => (
            <Link key={c.href} href={c.href} className="group rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/40">
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <c.icon className="size-4 text-brand-600" />
                {c.t}
                <ArrowRight className="ml-auto size-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" />
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">{c.d}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
