/**
 * 求人原稿の作成（追加開発の試作イメージ）。
 * 本番では生成AIが項目の抽出・文章の作成を行い、ここにあるチェックは決まった仕組み（ルール）で必ず通します。
 * このデモでは「項目：内容」の形の求人票をルールで読み取り、書かれていないことは推測せず「要確認」にします。
 */

export const SAMPLE_JOB = `株式会社サンプル物流 求人票
職種：営業マン（法人向けルート営業）
仕事内容：既存の取引先（食品メーカー・小売店など約40社）を訪問し、配送サービスの提案や契約内容の見直しを行います。新規開拓はほとんどありません。移動には社用車を使います。
給与：月給25万円〜32万円（固定残業代を含む）
勤務地：埼玉県川口市本町1-2-3（川口営業所）
勤務時間：9:00〜18:00（休憩60分）
休日：完全週休2日制（土日祝）、ただし土曜日は隔週出勤
福利厚生：社会保険完備、交通費支給（上限2万円/月）、社用車貸与
応募資格：普通自動車免許（AT限定可）、20代の若手男性が活躍中！`;

export type FieldKey = "company" | "title" | "employment" | "content" | "salary" | "location" | "hours" | "holiday" | "benefits" | "requirements" | "probation" | "changeScope" | "smoking";

export const FIELD_LABEL: Record<FieldKey, string> = {
  company: "会社名",
  title: "職種",
  employment: "雇用形態",
  content: "仕事内容",
  salary: "給与",
  location: "勤務地",
  hours: "勤務時間",
  holiday: "休日・休暇",
  benefits: "福利厚生",
  requirements: "応募資格",
  probation: "試用期間",
  changeScope: "業務・就業場所の変更の範囲",
  smoking: "受動喫煙の防止措置",
};

const LABELS: [FieldKey, RegExp][] = [
  ["title", /^(職種|募集職種|職種名)$/],
  ["employment", /^(雇用形態)$/],
  ["content", /^(仕事内容|業務内容)$/],
  ["salary", /^(給与|給料|賃金)$/],
  ["location", /^(勤務地|就業場所)$/],
  ["hours", /^(勤務時間|就業時間)$/],
  ["holiday", /^(休日|休日休暇|休日・休暇)$/],
  ["benefits", /^(福利厚生|待遇)$/],
  ["requirements", /^(応募資格|求める人物像|必須条件)$/],
  ["probation", /^(試用期間)$/],
  ["changeScope", /^(変更の範囲|業務の変更の範囲|就業場所の変更の範囲)$/],
  ["smoking", /^(受動喫煙|受動喫煙対策|喫煙)$/],
];

export type FieldState = { key: FieldKey; value: string | null; status: "ok" | "missing" | "conflict" | "fix"; note?: string };
export type Issue = { level: "must" | "check"; title: string; detail: string; field?: FieldKey; basis?: string };

export type Analysis = { fields: FieldState[]; issues: Issue[]; appeals: string[]; keywords: string[]; title: string; catchCopy: string };

const GENDER: [RegExp, string][] = [
  [/営業マン/g, "営業スタッフ"],
  [/セールスマン/g, "営業スタッフ"],
  [/ウェイトレス|ウェイター/g, "ホールスタッフ"],
  [/看護婦/g, "看護師"],
  [/保母/g, "保育士"],
];

export function analyzeJob(text: string): Analysis {
  const raw: Partial<Record<FieldKey, string>> = {};
  const lines = text.split(/\r?\n/);
  const company = text.match(/(株式会社|有限会社|合同会社)\s*\S+|\S+(株式会社|有限会社|合同会社)/);
  if (company) raw.company = company[0].replace(/\s*求人票$/, "");
  for (const line of lines) {
    const m = line.match(/^\s*([^：:]{1,14})[：:]\s*(.+)$/);
    if (!m) continue;
    const hit = LABELS.find(([, re]) => re.test(m[1].trim()));
    if (hit) raw[hit[0]] = m[2].trim();
  }

  const issues: Issue[] = [];
  const fields: FieldState[] = [];
  const add = (key: FieldKey, status: FieldState["status"], note?: string) => fields.push({ key, value: raw[key] ?? null, status, note });

  // 表現のチェック
  const allText = text;
  for (const [re, rep] of GENDER) {
    const m = allText.match(re);
    if (m) issues.push({ level: "must", title: `性別を限定する職種名「${m[0]}」`, detail: `「${rep}」などの性別を問わない表現に言い換えます。`, field: "title", basis: "男女雇用機会均等法" });
  }
  const genderPhrase = allText.match(/(男性|女性)(が活躍|歓迎|のみ|限定|向け)/);
  if (genderPhrase) issues.push({ level: "must", title: `性別に関する表現「${genderPhrase[0]}」`, detail: "原稿から外します（性別を限定・優先していると受け取られるおそれ）。", field: "requirements", basis: "男女雇用機会均等法" });
  const agePhrase = allText.match(/(\d{2}代|若手|若い方|\d{2}歳(まで|以下|未満))(の[^、。！!]*)?(活躍|歓迎|限定|まで|以下|未満)?/);
  if (agePhrase) issues.push({ level: "must", title: `年齢に関する表現「${agePhrase[0]}」`, detail: "年齢を限定・優先する表現は、法律で認められた例外に当たる場合を除いて使えないため、外します。", field: "requirements", basis: "労働施策総合推進法" });

  // 給与
  const salary = raw.salary;
  if (!salary) {
    add("salary", "missing", "給与の記載がありません。AIは推測で書きません");
    issues.push({ level: "must", title: "給与の記載がない", detail: "求人票に給与がないため、原稿の給与欄は空欄のまま「要確認」にしています。", field: "salary" });
  } else if (/固定残業/.test(salary) && !/(\d+)\s*時間/.test(salary)) {
    add("salary", "fix", "固定残業代の時間数・金額・超えた分の支払いが書かれていません");
    issues.push({ level: "must", title: "固定残業代の内訳がない", detail: "固定残業代を含む場合は、時間数・金額・超えた分を別に支払うことを明示する必要があります。担当者に確認して追記します。", field: "salary", basis: "若者雇用促進法に基づく指針" });
  } else add("salary", "ok");

  // 休日の矛盾
  const holiday = raw.holiday;
  if (!holiday) {
    add("holiday", "missing", "休日の記載がありません");
    issues.push({ level: "must", title: "休日の記載がない", detail: "休日・休暇は推測で書かず、要確認にしています。", field: "holiday" });
  } else if (/完全週休2日/.test(holiday) && /(隔週|土曜.*出勤|月\d回.*出勤)/.test(holiday)) {
    add("holiday", "conflict", "「完全週休2日制」と「土曜日は隔週出勤」が両立しません");
    issues.push({ level: "must", title: "休日の記載が矛盾している", detail: "「完全週休2日制（土日祝）」と「土曜日は隔週出勤」が両立しないため、どちらが正しいかを担当者に確認します。確認できるまで「土日祝休み」は原稿の訴求に使いません。", field: "holiday" });
  } else add("holiday", "ok");

  // そのほかの項目
  add("company", raw.company ? "ok" : "missing");
  add("title", raw.title ? (GENDER.some(([re]) => re.test(raw.title!)) ? "fix" : "ok") : "missing");
  if (!raw.employment) {
    add("employment", "missing", "正社員・契約社員などの記載がありません");
    issues.push({ level: "must", title: "雇用形態の記載がない", detail: "正社員・契約社員・パートなどを確認して追記します。", field: "employment" });
  } else add("employment", "ok");
  add("content", raw.content ? "ok" : "missing");
  add("location", raw.location ? "ok" : "missing");
  add("hours", raw.hours ? "ok" : "missing");
  add("benefits", raw.benefits ? "ok" : "missing");
  add("requirements", raw.requirements ? (genderPhrase || agePhrase ? "fix" : "ok") : "missing");
  for (const k of ["probation", "changeScope", "smoking"] as FieldKey[]) {
    if (!raw[k]) {
      add(k, "missing", "求人の募集時に明示が必要な項目です");
      issues.push({
        level: "check",
        title: `「${FIELD_LABEL[k]}」の記載がない`,
        detail: k === "changeScope" ? "2024年4月から、従事すべき業務と就業場所の「変更の範囲」の明示が必要になりました。" : "募集時に明示が必要な労働条件です。担当者に確認して追記します。",
        field: k,
        basis: "職業安定法施行規則",
      });
    } else add(k, "ok");
  }

  // 訴求ポイント（書かれている事実だけ）
  const appeals: string[] = [];
  const c = raw.content ?? "";
  if (/新規開拓(は)?(ほとんど|ほぼ)?(ありません|なし|ない)/.test(c)) appeals.push("新規開拓ほぼなし");
  if (/既存/.test(c)) appeals.push("既存の取引先が中心");
  if (/社用車/.test(c + (raw.benefits ?? ""))) appeals.push("社用車あり");
  if (/AT限定可/.test(raw.requirements ?? "")) appeals.push("AT限定可");
  if (/交通費/.test(raw.benefits ?? "")) appeals.push("交通費支給");
  if (raw.hours && /休憩/.test(raw.hours)) appeals.push(`${raw.hours.match(/\d{1,2}:\d{2}〜\d{1,2}:\d{2}/)?.[0] ?? ""}勤務`.replace(/^勤務$/, ""));
  if (holiday && !fields.find((f) => f.key === "holiday" && f.status === "conflict") && /土日祝/.test(holiday)) appeals.push("土日祝休み");

  let title = raw.title ?? "";
  for (const [re, rep] of GENDER) title = title.replace(re, rep);
  const tm = title.match(/^(.+?)（(.+?)）$/);
  const baseTitle = tm ? `${tm[2].replace(/向け/, "")}スタッフ`.replace(/営業スタッフスタッフ/, "営業スタッフ") : title;

  const keywords = [
    ...(/ルート営業/.test(title) ? ["ルート営業"] : []),
    ...(/法人/.test(title) ? ["法人営業"] : []),
    ...(raw.location?.match(/(\S+?[市区町村])/)?.[1] ? [raw.location!.match(/[都道府県](\S+?[市区町村])/)?.[1] ?? raw.location!.match(/(\S+?[市区町村])/)![1]] : []),
    ...(appeals.includes("社用車あり") ? ["車通勤・社用車"] : []),
    ...(appeals.includes("AT限定可") ? ["AT限定可"] : []),
  ];

  const catchCopy = appeals.length ? `${appeals.filter((a) => a !== "交通費支給" && !/勤務$/.test(a)).slice(0, 3).join("・")}の${baseTitle.replace(/スタッフ$/, "")}` : "";

  const ORDER = Object.keys(FIELD_LABEL) as FieldKey[];
  fields.sort((x, y) => ORDER.indexOf(x.key) - ORDER.indexOf(y.key));
  return { fields, issues, appeals: appeals.filter(Boolean), keywords, title: baseTitle, catchCopy };
}

export type Media = "air" | "indeed" | "box";

export const MEDIA: Record<Media, { name: string; titleMax: number; note: string }> = {
  air: { name: "Airワーク 採用管理", titleMax: 30, note: "（例）職種名・仕事内容・応募資格などの入力欄ごとに出力" },
  indeed: { name: "Indeed", titleMax: 30, note: "（例）職種名は検索されやすい一般的な名称にし、宣伝文句や記号は入れない" },
  box: { name: "求人ボックス", titleMax: 30, note: "（例）職種名に勤務地や特徴を短く添える" },
};

const NEED = (what: string) => `【要確認】${what}`;

export function buildDraft(a: Analysis, media: Media, raw: string): { label: string; value: string; warn?: boolean }[] {
  const get = (k: FieldKey) => a.fields.find((f) => f.key === k);
  const val = (k: FieldKey) => get(k)?.value ?? null;
  const loc = val("location");
  const city = loc?.match(/[都道府県](\S+?[市区町村])/)?.[1] ?? "";
  const titles: Record<Media, string> = {
    air: a.title,
    indeed: a.title.replace(/^(法人)?(ルート営業)スタッフ$/, "ルート営業（法人向け）"),
    box: `${a.title}${city ? `／${city}` : ""}`,
  };
  const content = val("content");
  const contentLines = content ? content.split(/(?<=。)/).filter(Boolean).map((s) => `・${s.trim()}`) : [];
  const req = val("requirements");
  const reqClean = req ? req.replace(/[、,]?\s*\d{2}代[^、。！!]*[！!]?/, "").replace(/[、,]?\s*(男性|女性)[^、。！!]*[！!]?/, "").trim() : null;
  const salary = get("salary");
  const holiday = get("holiday");

  const rows: { label: string; value: string; warn?: boolean }[] = [
    { label: "職種名", value: titles[media] },
    { label: "キャッチコピー", value: a.catchCopy || NEED("訴求できる事実が見つかりません"), warn: !a.catchCopy },
    { label: "雇用形態", value: val("employment") ?? NEED("雇用形態の記載がありません"), warn: !val("employment") },
    { label: "仕事内容", value: contentLines.length ? contentLines.join("\n") : NEED("仕事内容の記載がありません"), warn: !contentLines.length },
    { label: "応募資格", value: reqClean || NEED("応募資格の記載がありません"), warn: !reqClean },
    { label: "求める人物像", value: NEED("求人票に記載がないため、AIは書いていません。担当者が入力してください"), warn: true },
    {
      label: "給与",
      value: salary?.value ? (salary.status === "fix" ? `${salary.value}\n${NEED("固定残業代の時間数・金額・超えた分の支払いを追記")}` : salary.value) : NEED("給与の記載がありません"),
      warn: salary?.status !== "ok",
    },
    { label: "勤務地", value: loc ?? NEED("勤務地の記載がありません"), warn: !loc },
    { label: "勤務時間", value: val("hours") ?? NEED("勤務時間の記載がありません"), warn: !val("hours") },
    {
      label: "休日・休暇",
      value: holiday?.value ? (holiday.status === "conflict" ? NEED(`記載が矛盾しています（${holiday.value}）`) : holiday.value) : NEED("休日の記載がありません"),
      warn: holiday?.status !== "ok",
    },
    { label: "福利厚生", value: val("benefits") ?? NEED("福利厚生の記載がありません"), warn: !val("benefits") },
    { label: "試用期間", value: val("probation") ?? NEED("記載がありません（明示が必要な項目）"), warn: !val("probation") },
    { label: "変更の範囲", value: val("changeScope") ?? NEED("業務・就業場所の変更の範囲（明示が必要な項目）"), warn: !val("changeScope") },
    { label: "受動喫煙の防止措置", value: val("smoking") ?? NEED("記載がありません（明示が必要な項目）"), warn: !val("smoking") },
  ];
  void raw;
  return rows;
}

export function toCsv(a: Analysis, raw: string): string {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const out = [["媒体", "項目", "内容"].map(esc).join(",")];
  for (const m of Object.keys(MEDIA) as Media[]) {
    for (const r of buildDraft(a, m, raw)) out.push([MEDIA[m].name, r.label, r.value].map(esc).join(","));
  }
  return "﻿" + out.join("\r\n");
}
