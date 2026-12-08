"use client";

import { FlaskConical, Moon, RotateCcw, Rocket, ShieldCheck, TriangleAlert } from "lucide-react";
import { CATEGORY, CATEGORY_ORDER, DEFAULT_SETTINGS, RULE_LABEL } from "@/lib/data";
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
const FOLLOW_LABEL = ["日程のご確認", "新しい候補日時", "電話面談のご提案", "最終のご案内"];

export function RulesView() {
  const { settings: st } = useDemoState();

  return (
    <div>
      <PageHeader
        eyebrow="設定"
        title="自動化のルール"
        description="どの返信を自動で送り、どれを担当者に回すかを、ここで決めます。変更はすぐに「返信を試す」に反映されます。本番では、運用しながらこの設定を少しずつ広げていく想定です。"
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
              <p className="w-full text-[12px] text-slate-500">この時間にこちらから送るSMS（追客・リマインド）は、時間帯が明けた時刻に送信予約します。求職者から届いたSMSへのその場の返信だけは、夜間でもすぐに送ります。</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex w-40 items-center gap-2 font-semibold text-ink">
                <input type="checkbox" checked={st.mailQuiet} onChange={(e) => set({ mailQuiet: e.target.checked })} className="size-4 accent-brand-700" />
                メッセージも控える
              </label>
              <HourSelect value={st.mailQuietStart} onChange={(v) => set({ mailQuietStart: v })} disabled={!st.mailQuiet} />
              時〜翌
              <HourSelect value={st.mailQuietEnd} onChange={(v) => set({ mailQuietEnd: v })} disabled={!st.mailQuiet} />
              時
              <p className="w-full text-[12px] text-slate-500">初期設定ではオフです。深夜に返信してきた方には、すぐに候補日時を返すほうが予約につながりやすいためです。</p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="未返信者への追客" sub="面談の意向がある方だけが対象です。間隔は自由に変えられます。" />
          <div className="space-y-2.5 p-5 text-[13px]">
            {st.followHours.map((h, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 text-center text-[11px] font-bold text-slate-400">{i + 1}</span>
                <span className="w-36 text-ink">{FOLLOW_LABEL[i]}</span>
                <span className="text-slate-500">初回の連絡から</span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={h}
                  onChange={(e) => {
                    const v = Math.max(1, Math.min(240, Number(e.target.value) || 1));
                    const next = [...st.followHours];
                    next[i] = v;
                    set({ followHours: next });
                  }}
                  className="h-8 w-20 rounded-md border border-slate-300 px-2 text-right tnum"
                />
                <span className="text-slate-500">時間後</span>
              </div>
            ))}
            <p className="pt-1 text-[12px] text-slate-500">送る直前に、返信・辞退・予約・苦情のどれかがRDS・メール・SMSのいずれかで届いていないかを確認し、届いていれば止めます。追客は最後に連絡した経路だけで送ります。</p>
            <div className="flex items-center gap-2 pt-2">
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
              "どの経路で返信・辞退・停止希望があっても、すべての経路の追客を止める",
              "RDSは利用約款に沿って、取り込みと送信を担当者の操作で行う（自動ツールは使わない）",
              "予約の確定直前に空き枠を再確認し、二重予約を防止",
              "送信に失敗したら自動で再送せず、担当者に通知",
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
        <Note>
          担当者がいない夜間・休日でも、面談希望の方への候補日時の提示から予約の確定までを自動で行えます。人が判断すべき返信（苦情・個別相談・健康に関わる内容・根拠のない質問・判断できない返信）だけが「要確認」に残り、翌朝に担当者が対応します。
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
