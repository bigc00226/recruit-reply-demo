"use client";

import { BellRing, FlaskConical, Moon, RotateCcw, Rocket, Settings2, ShieldCheck, TriangleAlert } from "lucide-react";
import { CATEGORY, CATEGORY_ORDER, DEFAULT_SETTINGS, NOTIFY_LABEL, RULE_LABEL } from "@/lib/data";
import { update, useDemoState } from "@/lib/store";
import type { Category, RuleAction, Settings } from "@/lib/types";
import { Button, Card, CardHeader, Note, PageHeader, cx } from "@/components/ui";

function set(patch: Partial<Settings>) {
  update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

const LOCKED: Partial<Record<Category, RuleAction[]>> = {
  complaint: ["auto", "approve"], // 苦情は自動で返さない
  unknown: ["auto"], // 判断不能は自動送信しない
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function RulesView() {
  const { settings: st } = useDemoState();

  return (
    <div>
      <PageHeader
        eyebrow="設定"
        title="設定"
        description="どの返信を自動で送り、どれを担当者に回すか、いつ何を送るかを、ここで決めます。変更はすぐに「体験」に反映されます。本番でも、この画面の設定はお客様ご自身で変えられます（開発者への依頼は不要）。"
        actions={
          <Button size="sm" onClick={() => set(DEFAULT_SETTINGS)}>
            <RotateCcw className="size-3.5" />
            初期設定に戻す
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="xl:col-span-2">
          <CardHeader icon={<ShieldCheck className="size-4.5" />} title="運用モード" sub="試作の段階ではすべての送信を担当者が確認し、精度を確かめてから本番モードに切り替えます。" />
          <div className="grid gap-3 p-5 md:grid-cols-2">
            {[
              { id: "trial" as const, icon: FlaskConical, t: "試作モード", d: "AIが分類・候補日時・文面まで用意し、送信はすべて担当者が承認してから。分類の精度と文面を実データで確かめる段階です。" },
              { id: "live" as const, icon: Rocket, t: "本番モード", d: "下の表のルールどおりに動きます。面談希望や停止希望などの定型的な対応は、夜間・休日も自動で行います。" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => set({ mode: m.id })}
                className={cx("rounded-xl border-2 p-4 text-left transition-colors", st.mode === m.id ? "border-brand-600 bg-brand-50/60" : "border-slate-200 hover:border-slate-300")}
                aria-pressed={st.mode === m.id}
              >
                <div className="flex items-center gap-2 text-sm font-bold text-ink">
                  <m.icon className="size-4 text-brand-700" />
                  {m.t}
                  {st.mode === m.id && <span className="ml-auto rounded bg-brand-700 px-1.5 py-px text-[10px] font-bold text-white">選択中</span>}
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">{m.d}</p>
              </button>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="分類ごとの扱い（本番モード）" sub="苦情は自動で返信しない、判断不能は自動送信しない、という安全のための制限は外せません。" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                  <th className="px-5 py-2.5 font-semibold">分類</th>
                  <th className="px-3 py-2.5 font-semibold">ご提示資料の方針</th>
                  <th className="px-5 py-2.5 font-semibold">扱い</th>
                </tr>
              </thead>
              <tbody>
                {CATEGORY_ORDER.map((c) => (
                  <tr key={c} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3 font-semibold text-ink">{CATEGORY[c].label}</td>
                    <td className="px-3 py-3 text-slate-600">{CATEGORY[c].handling}</td>
                    <td className="px-5 py-3">
                      <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                        {(["auto", "approve", "human"] as RuleAction[]).map((r) => {
                          const locked = LOCKED[c]?.includes(r);
                          return (
                            <button
                              key={r}
                              type="button"
                              disabled={locked}
                              onClick={() => set({ rules: { ...st.rules, [c]: r } })}
                              className={cx(
                                "rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors",
                                locked ? "cursor-not-allowed text-slate-300 line-through decoration-slate-300" : st.rules[c] === r ? "bg-white text-brand-800 shadow-sm" : "text-slate-500 hover:text-ink",
                              )}
                              title={locked ? "安全のため選べません" : undefined}
                            >
                              {RULE_LABEL[r]}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-4">
            <label className="flex flex-wrap items-center gap-3 text-[13px]">
              <span className="font-semibold text-ink">確信度の基準</span>
              <input
                type="range"
                min={60}
                max={95}
                step={5}
                value={Math.round(st.threshold * 100)}
                onChange={(e) => set({ threshold: Number(e.target.value) / 100 })}
                className="w-56 accent-brand-700"
              />
              <span className="tnum w-10 font-bold text-ink">{Math.round(st.threshold * 100)}%</span>
              <span className="text-[12px] text-slate-500">AIの確信度がこれより低い返信は、分類にかかわらず担当者に回します</span>
            </label>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<Moon className="size-4.5" />} title="送信する時間帯" sub="担当者がいない時間も、求職者の生活時間に配慮して送ります。" />
          <div className="space-y-4 p-5 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-40 font-semibold text-ink">SMSを送らない時間</span>
              <HourSelect value={st.smsQuietStart} onChange={(v) => set({ smsQuietStart: v })} />
              時〜翌
              <HourSelect value={st.smsQuietEnd} onChange={(v) => set({ smsQuietEnd: v })} />
              時
              <p className="w-full text-[12px] text-slate-500">この時間にこちらから送るSMS（前日のご案内）は、時間帯が明けた時刻に送ります。求職者の予約や返信へのその場の応答だけは、夜間でもすぐに送ります。</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex w-40 items-center gap-2 font-semibold text-ink">
                <input type="checkbox" checked={st.mailQuiet} onChange={(e) => set({ mailQuiet: e.target.checked })} className="size-4 accent-brand-700" />
                メールも控える
              </label>
              <HourSelect value={st.mailQuietStart} onChange={(v) => set({ mailQuietStart: v })} disabled={!st.mailQuiet} />
              時〜翌
              <HourSelect value={st.mailQuietEnd} onChange={(v) => set({ mailQuietEnd: v })} disabled={!st.mailQuiet} />
              時
              <p className="w-full text-[12px] text-slate-500">初期設定ではオフです。深夜に予約や返信をした方には、すぐに確定の連絡を返すほうが安心していただけるためです。</p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<BellRing className="size-4.5" />} title="RDSの新着の通知と、前日のご案内" sub="未返信・未予約の方への追客は行いません。こちらから送るのは前日のご案内の1回だけです。" />
          <div className="space-y-4 p-5 text-[13px]">
            <div>
              <div className="mb-1.5 font-semibold text-ink">RDSの新着を知らせる先</div>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                {(["phone", "teams", "mail"] as Settings["notifyTo"][]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => set({ notifyTo: k })}
                    className={cx("rounded-md px-2.5 py-1 text-[12px] font-semibold", st.notifyTo === k ? "bg-white text-brand-800 shadow-sm" : "text-slate-500 hover:text-ink")}
                  >
                    {NOTIFY_LABEL[k]}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[12px] text-slate-500">通知を受けた担当者が、RDSで用意された定型文を1回送ります（約30秒）。RDSの画面をシステムが操作することはありません。</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">前日のご案内</span>
              面談の前日
              <HourSelect value={st.remindHour} onChange={(v) => set({ remindHour: v })} />
              時に
              <select
                value={st.remindChannel}
                onChange={(e) => set({ remindChannel: e.target.value as Settings["remindChannel"] })}
                className="h-8 rounded-md border border-slate-300 bg-white px-2"
              >
                <option value="prefer">求職者が選んだ連絡方法で</option>
                <option value="mail">メールで</option>
                <option value="sms">SMSで</option>
              </select>
              送る
              <p className="w-full text-[12px] text-slate-500">当日のSMSリマインドは送りません。辞退・停止希望・苦情があった方や、RDSで新着があり担当者が確認中の方には送りません。</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">1人に1日に送る上限</span>
              <input
                type="number"
                min={1}
                max={10}
                value={st.dailyLimit}
                onChange={(e) => set({ dailyLimit: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })}
                className="h-8 w-16 rounded-md border border-slate-300 px-2 text-right tnum"
              />
              <span className="text-slate-500">通</span>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="担当者の割り当て" />
          <div className="space-y-2 p-5 text-[13px]">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-brand-200 bg-brand-50/40 p-3">
              <input type="checkbox" checked={st.scoutSenderFirst} onChange={(e) => set({ scoutSenderFirst: e.target.checked })} className="mt-0.5 size-4 accent-brand-700" />
              <span>
                <span className="block font-semibold text-ink">RDS経由の方は、スカウトを送った担当者が面談する</span>
                <span className="block text-[12px] text-slate-500">RDSのルール（初回面談はスカウトの送信者が原則）に合わせ、予約ページにはその担当者の空き枠だけを出します。</span>
              </span>
            </label>
            <div className="pt-1 text-[12px] font-semibold text-slate-500">それ以外（他媒体など）の割り当て方</div>
            {[
              { id: "least" as const, t: "担当件数が少ない人を優先", d: "負担が偏らないように割り当てます" },
              { id: "order" as const, t: "順番に割り当て", d: "山本 → 佐々木 → 中村 の順に回します" },
            ].map((o) => (
              <label key={o.id} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                <input type="radio" name="assign" checked={st.assign === o.id} onChange={() => set({ assign: o.id })} className="mt-0.5 size-4 accent-brand-700" />
                <span>
                  <span className="block font-semibold text-ink">{o.t}</span>
                  <span className="block text-[12px] text-slate-500">{o.d}</span>
                </span>
              </label>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader icon={<TriangleAlert className="size-4.5" />} title="誤送信を防ぐしくみ・障害時の動き" sub="設定では変えられない、常に有効な安全装置です。" />
          <ul className="space-y-1.5 p-5 text-[12.5px] leading-relaxed text-slate-700">
            {[
              "自動で送る文面は、承認済みの定型文に日時やURLを差し込むだけ（AIがその場で作文しない）",
              "送信の直前に、停止希望・辞退・苦情・予約済みの記録をもう一度確認",
              "同じ内容の二重送信を防止。同じ内容をほかの経路で重ねて送らず、1人あたりの1日の送信数にも上限",
              "どの経路で辞退・停止希望があっても、すべての経路の送信（前日のご案内を含む）を止める",
              "RDSで新着があった方への自動送信は、担当者がRDSで内容を確認するまで保留する",
              "RDSは利用約款に沿って、画面の自動操作や本文の取り込みは行わない（新着通知を合図に担当者へ知らせ、送信は担当者が行う）",
              "予約の確定直前に空き枠を再確認し、二重予約を防止",
              "送信に失敗したら、担当者にすぐ通知（SMSが届かない場合はメールで送り直す）",
              "AIの応答がない・おかしいときは、自動送信を止めて担当者に回す",
              "すべての送受信と判断理由を記録し、毎日バックアップ",
              "氏名・電話番号・メールアドレスは伏せてからAIに渡す",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />
                {t}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4">
        <Note icon={<Settings2 className="size-4" />}>
          担当者の操作は、RDSの新着1件につき定型文を1回送るだけです（約30秒）。予約ページからの予約、確定の連絡、前日のご案内、メール・SMSで届いた返信への対応は、夜間・休日も自動で動きます。人が判断すべき返信（苦情・個別相談・健康に関わる内容・根拠のない質問・判断できない返信）だけが「要確認」に残ります。本番では、この画面の設定に加えて、定型文の文面・よくある質問の回答・面談枠・担当者の勤務時間も、お客様が管理画面で変えられます。
        </Note>
      </div>
    </div>
  );
}

function HourSelect({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} disabled={disabled} className="h-8 rounded-md border border-slate-300 bg-white px-2 tnum disabled:text-slate-300">
      {HOURS.map((h) => (
        <option key={h} value={h}>
          {h}
        </option>
      ))}
    </select>
  );
}
