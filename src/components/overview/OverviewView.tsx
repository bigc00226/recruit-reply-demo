import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Bot,
  CalendarCheck,
  CalendarCheck2,
  CircleCheck,
  Cog,
  Hand,
  HeartHandshake,
  LayoutDashboard,
  Mail,
  MessageSquareText,
  Moon,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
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

const FLOW: { who: "system" | "staff" | "applicant"; t: string; d: string; icon: typeof Bot }[] = [
  { who: "system", t: "RDSの新着通知を受信", d: "Microsoft 365に届く通知メール（本文なし）を合図にします", icon: Mail },
  { who: "system", t: "担当者へすぐに通知", d: "担当者のスマホ・Teams・メールに知らせます", icon: BellRing },
  { who: "staff", t: "定型文をRDSで1回送る", d: "予約ページのURL入りの文面をコピーして送るだけ（約30秒）", icon: Hand },
  { who: "applicant", t: "予約ページで日時を選ぶ", d: "24時間いつでも。電話番号・メール・希望の連絡方法も入力", icon: CalendarCheck },
  { who: "system", t: "確保・登録・確定の連絡", d: "空き枠の再確認、Googleカレンダー登録、面談URL、SMSかメールで連絡", icon: CalendarCheck2 },
  { who: "system", t: "前日のご案内", d: "面談の前日に1回だけ。その後の返信もAIが仕分けます", icon: Smartphone },
];

const WHO: Record<(typeof FLOW)[number]["who"], { label: string; cls: string }> = {
  system: { label: "システム", cls: "bg-brand-50 text-brand-800 ring-brand-200" },
  staff: { label: "担当者", cls: "bg-amber-50 text-amber-900 ring-amber-200" },
  applicant: { label: "求職者", cls: "bg-sky-50 text-sky-900 ring-sky-200" },
};

const SCOPE: { step: string; level: Level; how: string; demo?: { href: string; label: string } }[] = [
  {
    step: "RDSの返信の受け取り",
    level: "semi",
    how: "RDSの新着通知メールを自動で受信し、担当者へすぐに通知します。通知には本文が含まれないため、本文の確認は担当者がRDSで行います。利用約款でRPAを含む自動巡回が禁止されているため、画面の自動操作や本文の取り込みはしません。公式に認められた連携手段があれば調査で確認し、使える場合は担当者の操作をなくします。",
    demo: { href: "/try", label: "体験" },
  },
  {
    step: "RDSでの日程の案内",
    level: "semi",
    how: "予約ページのURLを入れた定型文をシステムが用意し、担当者がRDSで1回送ります（約30秒）。返信後のメッセージにURLを書いてよいかは、事務局に確認してから本番の文面を決めます。",
    demo: { href: "/try", label: "体験" },
  },
  { step: "予約ページでの日時の受付", level: "auto", how: "24時間受付。Googleカレンダーの空き枠だけを表示し、RDS経由の方はスカウトを送った担当者の枠だけを出せます。", demo: { href: "/try", label: "体験" } },
  { step: "同一人物の判定・履歴の一元管理", level: "auto", how: "RDSの会員ID・電話番号・メールアドレスで同じ方を特定し、RDS・予約ページ・メール・SMSのやり取りをひとつの履歴にまとめます。", demo: { href: "/applicants", label: "求職者・対応履歴" } },
  { step: "カレンダー登録・面談URLの発行", level: "auto", how: "確定の直前に空き枠を再確認して確保（二重予約の防止）。", demo: { href: "/calendar", label: "面談カレンダー" } },
  { step: "予約確定の連絡", level: "auto", how: "求職者が選んだ方法で、SMS（今の業務用携帯の番号）またはメール（Microsoft 365）で送ります。" },
  { step: "面談前日のご案内", level: "auto", how: "前日の決まった時刻に1回だけ。当日のSMSリマインドは行いません。", demo: { href: "/rules", label: "設定" } },
  {
    step: "メール・SMSで届いた返信の分析と対応",
    level: "auto",
    how: "AIが6つに分類し、日程変更・よくある質問・時期未定・辞退には定型文で対応。苦情・個別相談・健康に関わる内容・判断できない返信は自動送信せず担当者へ。",
    demo: { href: "/try", label: "体験" },
  },
  { step: "RDSで届いた予約後の返信", level: "semi", how: "通知を受けた時点で、その方への自動送信を保留。担当者がRDSで読み、「予定どおり」「日程を変える」「辞退・停止」から選びます。", demo: { href: "/try", label: "体験" } },
  { step: "辞退・停止時の誤送信防止", level: "auto", how: "どの経路での申し出でも、RDS・メール・SMSのすべての送信（前日のご案内を含む）を止めます。送信の直前にも再確認します。" },
  { step: "KPI・歩留まり・CPA", level: "semi", how: "返信・案内・予約・実施は自動で集計。推薦・内定・決定と、月ごとの媒体費用だけは担当者の入力が必要です。", demo: { href: "/dashboard", label: "管理画面・KPI" } },
  { step: "他媒体の追加", level: "depends", how: "Indeed・Airワーク・求人ボックス・自社LPなど。媒体ごとの規約と、通知メール・フォーム・公式の連携手段を確認してから追加します。" },
];

const MANUAL: [string, string][] = [
  ["RDSの新着ごとに、用意された定型文をRDSで送る", "1件約30秒（月50〜60件で約30分）"],
  ["RDSで予約後に届いた返信を読んで、対応を選ぶ", "1件1分ほど"],
  ["苦情・個別相談・健康に関わる内容・判断できない返信への対応", "内容による"],
  ["資料に根拠のない質問（求人ごとの給与・休日など）への回答", "1件数分"],
  ["推薦・内定・決定の登録と、月ごとの媒体費用の入力", "月10分ほど"],
  ["担当者の予定をGoogleカレンダーに入れておく", "ふだんどおり"],
  ["面談・求人紹介・キャリア支援そのもの", "—"],
];

export function OverviewView() {
  return (
    <div className="space-y-8">
      {/* ヒーロー */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-[#14233a] px-6 py-8 text-white sm:px-10 sm:py-10">
        <div className="max-w-3xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100">
            <Moon className="size-3.5" />
            夜間・休日も、予約から前日のご案内まで自動で
          </div>
          <h1 className="text-[26px] font-bold leading-snug tracking-tight sm:text-[32px]">
            RDSの返信から面談予約まで、
            <br className="hidden sm:block" />
            担当者の操作は1回・約30秒。
          </h1>
          <p className="mt-4 text-[14px] leading-relaxed text-brand-100">
            RDSの新着通知を合図に担当者へすぐ知らせ、予約ページの案内を1回送るだけで、あとは求職者が自分で日時を選びます。カレンダー登録・確定の連絡・前日のご案内・メールとSMSで届いた返信への対応・KPIの集計までを自動で行います。RDSの画面の自動操作は行わず、利用約款に沿った方法だけを使います。
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <ButtonLink href="/try" size="lg" className="bg-white text-brand-900 hover:bg-brand-50">
              <MessageSquareText className="size-4" />
              RDSの返信から試してみる
              <ArrowRight className="size-4" />
            </ButtonLink>
            <ButtonLink href="/dashboard" size="lg" className="bg-white/10 text-white ring-1 ring-inset ring-white/25 hover:bg-white/20">
              <LayoutDashboard className="size-4" />
              管理画面を見る
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* 流れ */}
      <section>
        <h2 className="mb-1 text-[15px] font-bold text-ink">RDSの返信から面談までの流れ</h2>
        <p className="mb-3 text-xs text-slate-500">担当者が手を動かすのは3番目だけです。予約ページは24時間受け付けるため、夜間・休日の予約も翌朝を待たずに確定します。</p>
        <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          {FLOW.map((f, i) => (
            <li key={f.t} className={cx("rounded-xl border bg-white p-3.5", f.who === "staff" ? "border-amber-300" : "border-slate-200")}>
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-500">{i + 1}</span>
                <span className={cx("rounded px-1.5 py-px text-[10.5px] font-bold ring-1", WHO[f.who].cls)}>{WHO[f.who].label}</span>
                <f.icon className="ml-auto size-4 text-slate-400" />
              </div>
              <div className="mt-2 text-[13px] font-bold leading-snug text-ink">{f.t}</div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">{f.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 目的 */}
      <section>
        <h2 className="mb-3 text-[15px] font-bold text-ink">この仕組みで目指すこと</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["対応スピード", "RDSの新着をすぐ知らせ、スマホから日程の案内まで数分"],
            ["取りこぼしの防止", "予約ページは24時間受付。夜間・休日の予約も担当者の操作なしで確定"],
            ["面談実施率", "前日のご案内と、変更・キャンセルへのすぐの対応で欠席を減らす"],
            ["担当者の工数削減", "RDSの操作は1件約30秒。日程調整・確認・連絡の手作業をなくす"],
            ["費用対効果の判断", "媒体別の歩留まりと、面談単価・決定単価（CPA）を一画面で"],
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
          自動で送る文面は、AIがその場で作文するのではなく、あらかじめ承認いただいた定型文に日時やURLを差し込む形にします。AIの役割は「読む」ことに絞るため、誤った情報を送るおそれがありません。
        </p>
        <div className="grid gap-3 lg:grid-cols-3">
          {[
            {
              icon: Bot,
              title: "AIがすること",
              tone: "border-brand-200 bg-brand-50/60",
              items: ["メール・SMSで届いた返信の意向を6つに分類（確信度つき）", "「来週の夜」などの日時を読み取る", "資料に根拠がある質問だけ回答案を作る", "AIに渡す前に氏名・電話番号などを伏せる"],
            },
            {
              icon: Cog,
              title: "決まった仕組みがすること",
              tone: "border-sky-200 bg-sky-50/60",
              items: [
                "RDSの新着を担当者へ通知し、送る定型文を用意",
                "予約ページの空き枠表示と、確定直前の再確認",
                "RDSで新着があった方への自動送信は、担当者の確認まで保留",
                "辞退・停止はすべての経路の送信を止める",
                "こちらから送るSMSは夜間を避ける",
              ],
            },
            {
              icon: UserRound,
              title: "人がすること",
              tone: "border-amber-200 bg-amber-50/60",
              items: ["RDSで定型文を1回送る（約30秒）", "RDSで届いた予約後の返信を読んで選ぶ", "苦情・個別相談・健康に関わる内容・判断できない返信", "根拠のない質問（給与・休日など）への回答", "面談・求人紹介・キャリア支援"],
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
            sub="RDSの公式な連携手段、RDSの通知メールの中身、業務用携帯の機種を、最初の調査で確認してから確定します。"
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
          <p className="border-t border-slate-100 px-5 py-2.5 text-[11.5px] text-slate-500">今回の対象外：求人原稿の作成、段階的な追客、中長期のフォロー、無断欠席後の複雑なフォロー、当日のSMSリマインド。</p>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<UserRound className="size-4.5" />} title="導入後も担当者に残る作業と、かかる時間" sub="自動化しないほうがよいもの・人にしかできないものです。" />
          <ul className="divide-y divide-slate-50 px-5 py-2 text-[13px] leading-relaxed text-slate-700">
            {MANUAL.map(([m, t]) => (
              <li key={m} className="flex items-start gap-3 py-2">
                <span className="mt-[8px] size-1.5 shrink-0 rounded-full bg-amber-500" />
                <span className="flex-1">{m}</span>
                <span className="shrink-0 text-right text-[12px] text-slate-500">{t}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader icon={<CalendarCheck2 className="size-4.5" />} title="経路ごとの自動化" sub="規約で許可された方法だけを使います。無断のスクレイピングや画面の自動操作は行いません。" />
          <div className="space-y-2.5 px-5 py-4 text-[13px]">
            {(
              [
                ["メール（Microsoft 365）", "いまのメールアドレスのまま、受信・送信とも自動。システムが読めるメールボックスを、管理者の設定で必要なものだけに限定します", "auto"],
                ["SMS（今の業務用携帯の番号）", "業務用携帯がAndroidなら、連携アプリを入れて今の番号のまま受信・送信を自動化できます（月30件ほどの規模向け）。iPhoneは自動化できないため、配信サービスの番号に切り替える方法になります", "depends"],
                ["RDS", "新着通知メールで担当者へ知らせ、用意した定型文の送信だけ担当者が行います。画面の自動操作・本文の取り込みはしません。公式の連携手段が使えれば、担当者の操作もなくせます", "semi"],
                ["予約ページ", "24時間受付。Googleカレンダーの空き枠と連動し、確定の直前に再確認します", "auto"],
              ] as [string, string, Level][]
            ).map(([k, v, l]) => (
              <div key={k} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{k}</span>
                  <span className={cx("shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold", LEVEL[l].cls)}>{LEVEL[l].label}</span>
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600">{v}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <Card>
        <CardHeader icon={<Plus className="size-4.5" />} title="あとから媒体を足すとき" sub="Indeed・Airワーク・求人ボックス・自社LPなどを、同じ仕組みに乗せられる作りにします。" />
        <div className="grid gap-3 px-5 py-4 text-[12.5px] leading-relaxed text-slate-600 md:grid-cols-3">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="font-semibold text-ink">自社LP・フォーム</div>
            フォームの送信を受け口にして、そのまま予約ページ・履歴・KPIにつなげます。
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="font-semibold text-ink">通知メールが届く媒体</div>
            RDSと同じく、応募の通知メールを合図に担当者へ知らせ、予約ページへ案内します。
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="font-semibold text-ink">公式の連携機能がある媒体</div>
            媒体が認めている連携機能（API）を使い、応募の受け取りから自動化します。
          </div>
        </div>
        <p className="border-t border-slate-100 px-5 py-2.5 text-[11.5px] text-slate-500">媒体ごとに規約と連携手段を確認してから追加します。媒体別のKPIは、管理画面の表に行が増える形で比べられます。</p>
      </Card>

      <Note icon={<HeartHandshake className="size-4" />}>
        AIが体調や病気などの情報から面談や採用の可否を判断することはありません。どの経路で停止を希望された場合も、お礼の1通を最後に、RDS・メール・SMSのすべてで送信を止めます。
      </Note>

      <section>
        <h2 className="mb-3 text-[15px] font-bold text-ink">このデモで試せること</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: "/try", icon: MessageSquareText, t: "体験", d: "RDSの新着通知から、担当者の定型文の送信、求職者の予約、予約後のメール・SMS・RDSでの返信までを、順に操作できます。" },
            { href: "/rules", icon: SlidersHorizontal, t: "設定", d: "通知先、前日のご案内の時刻、分類ごとの扱いなど、お客様が自分で変えられる設定です。右上の時刻を「平日の深夜」にすると夜間の動きも確認できます。" },
            { href: "/dashboard", icon: LayoutDashboard, t: "管理画面・KPI", d: "要対応の件数、歩留まり、媒体別の面談単価・決定単価（CPA）を一画面で。" },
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
