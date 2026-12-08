"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck, Copy, Download, FileSearch, Info, Link2, OctagonX, Sparkles, TriangleAlert } from "lucide-react";
import { FIELD_LABEL, MEDIA, SAMPLE_JOB, analyzeJob, buildDraft, toCsv, type Analysis, type Media } from "@/lib/jobads";
import { Button, Card, CardHeader, Note, PageHeader, Pill, cx } from "@/components/ui";

const FIELD_STATUS = {
  ok: { label: "読み取り済み", icon: CircleCheck, cls: "text-emerald-700" },
  missing: { label: "要確認：記載なし", icon: CircleAlert, cls: "text-amber-700" },
  conflict: { label: "要確認：矛盾", icon: OctagonX, cls: "text-rose-600" },
  fix: { label: "要修正", icon: TriangleAlert, cls: "text-amber-700" },
} as const;

export function JobAdsView() {
  const [text, setText] = useState(SAMPLE_JOB);
  const [result, setResult] = useState<{ a: Analysis; raw: string } | null>(null);
  const [media, setMedia] = useState<Media>("air");
  const [copied, setCopied] = useState(false);

  const run = () => setResult({ a: analyzeJob(text), raw: text });

  const draft = result ? buildDraft(result.a, media, result.raw) : [];

  const download = () => {
    if (!result) return;
    const blob = new Blob([toCsv(result.a, result.raw)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "求人原稿_一括出力_デモ.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft.map((r) => `■${r.label}\n${r.value}`).join("\n\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* クリップボードが使えない環境では何もしない */
    }
  };

  const must = result?.a.issues.filter((i) => i.level === "must") ?? [];
  const check = result?.a.issues.filter((i) => i.level === "check") ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="追加開発のご相談｜試作イメージ"
        title="求人原稿の作成"
        description="求人票から項目を読み取り、掲載媒体ごとの原稿を作ります。書かれていない給与・休日・福利厚生などをAIが推測で書くことはなく、確認が必要な項目として表示します。性別・年齢の表現や、募集時に明示が必要な項目の抜けも自動でチェックします。"
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader icon={<FileSearch className="size-4.5" />} title="求人票の読み込み" sub="架空の求人票を入れてあります。わざと問題のある表現や抜けを含めています。自由に書き換えて試せます。" />
            <div className="space-y-3 p-5">
              <label className="block">
                <span className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-slate-500">
                  <Link2 className="size-3.5" />
                  求人URL（本番のみ）
                </span>
                <input
                  disabled
                  placeholder="https://example.jp/recruit/12345"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-400"
                  aria-describedby="url-note"
                />
                <span id="url-note" className="mt-1 block text-[11.5px] text-slate-500">
                  本番では、掲載の許可を得たページや企業の採用ページから読み込みます。各サービスの利用規約・転載の許可・著作権を守ることが前提です。
                </span>
              </label>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={12}
                className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-[12.5px] leading-relaxed outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                aria-label="求人票の本文"
              />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" onClick={run}>
                  <Sparkles className="size-4" />
                  読み取って原稿を作る
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setText(SAMPLE_JOB);
                    setResult(null);
                  }}
                >
                  例文に戻す
                </Button>
              </div>
            </div>
          </Card>

          {result && (
            <Card className="animate-fade-up">
              <CardHeader title="読み取った項目" sub="書かれていた内容だけを使います。" />
              <ul className="divide-y divide-slate-50">
                {result.a.fields.map((f) => {
                  const st = FIELD_STATUS[f.status];
                  const Icon = st.icon;
                  return (
                    <li key={f.key} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 px-5 py-2 text-[12.5px]">
                      <span className="font-semibold text-slate-600">{FIELD_LABEL[f.key]}</span>
                      <span>
                        <span className={cx("inline-flex items-center gap-1 text-[11.5px] font-semibold", st.cls)}>
                          <Icon className="size-3.5" />
                          {st.label}
                        </span>
                        {f.value && <span className="mt-0.5 block text-slate-700">{f.value}</span>}
                        {f.note && <span className="mt-0.5 block text-[11.5px] text-slate-500">{f.note}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {!result ? (
            <Card className="p-8 text-center text-[13px] text-slate-500">
              <Sparkles className="mx-auto size-6 text-brand-500" />
              <p className="mt-3">「読み取って原稿を作る」を押すと、チェックの結果と媒体ごとの原稿がここに表示されます。</p>
            </Card>
          ) : (
            <>
              <Card className="animate-fade-up">
                <CardHeader
                  icon={<TriangleAlert className="size-4.5" />}
                  title="チェックの結果"
                  right={
                    <div className="flex gap-1.5">
                      <Pill tone="rose">修正が必要 {must.length}</Pill>
                      <Pill tone="amber">確認が必要 {check.length}</Pill>
                    </div>
                  }
                />
                <ul className="divide-y divide-slate-50">
                  {[...must, ...check].map((i, k) => (
                    <li key={k} className="flex gap-3 px-5 py-2.5 text-[12.5px]">
                      {i.level === "must" ? <OctagonX className="mt-0.5 size-4 shrink-0 text-rose-600" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />}
                      <div className="min-w-0">
                        <div className="font-semibold text-ink">{i.title}</div>
                        <div className="leading-relaxed text-slate-600">{i.detail}</div>
                        {i.basis && <div className="mt-0.5 text-[11px] text-slate-400">関連：{i.basis}</div>}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="animate-fade-up">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
                  <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-0.5">
                    {(Object.keys(MEDIA) as Media[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMedia(m)}
                        className={cx("rounded-md px-2.5 py-1 text-[12px] font-semibold", media === m ? "bg-white text-brand-800 shadow-sm" : "text-slate-500 hover:text-ink")}
                      >
                        {MEDIA[m].name}
                      </button>
                    ))}
                  </div>
                  <div className="ml-auto flex gap-1.5">
                    <Button size="sm" onClick={copy}>
                      <Copy className="size-3.5" />
                      {copied ? "コピーしました" : "コピー"}
                    </Button>
                    <Button size="sm" variant="primary" onClick={download}>
                      <Download className="size-3.5" />
                      CSVで一括出力
                    </Button>
                  </div>
                </div>
                <div className="px-5 pt-3 text-[11.5px] text-slate-500">{MEDIA[media].note}</div>
                <dl className="divide-y divide-slate-50 px-5 pb-3">
                  {draft.map((r) => (
                    <div key={r.label} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 py-2.5 text-[13px]">
                      <dt className="font-semibold text-slate-600">
                        {r.label}
                        {r.label === "職種名" && <span className="mt-0.5 block text-[10.5px] font-normal text-slate-400 tnum">{r.value.length}字</span>}
                      </dt>
                      <dd className={cx("whitespace-pre-wrap leading-relaxed", r.warn ? "rounded-md bg-amber-50 px-2 py-1 text-amber-900" : "text-ink")}>{r.value}</dd>
                    </div>
                  ))}
                </dl>
                {result.a.keywords.length > 0 && (
                  <div className="border-t border-slate-100 px-5 py-3 text-[12px] text-slate-600">
                    検索されやすい言葉（書かれている事実から）：
                    {result.a.keywords.map((k) => (
                      <Pill key={k} tone="brand" className="ml-1">
                        {k}
                      </Pill>
                    ))}
                  </div>
                )}
              </Card>

              <Note tone="slate" icon={<Info className="size-4" />}>
                媒体ごとの入力項目・文字数・禁止表現は、正式な開発の前に各媒体の最新の掲載基準を確認して設定します（ここに表示している内容は仮のものです）。御社独自の原稿ルールもチェック項目として追加できます。公式の一括登録やAPIが使える媒体は掲載まで連携し、使えない媒体はCSV・コピーでの半自動にします。
              </Note>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
