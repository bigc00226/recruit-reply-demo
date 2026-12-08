/**
 * 返信の読み取り（デモ版）。
 * 本番では生成AIが分類・日時の読み取りを行います。このデモでは、同じ入出力の形をブラウザ内の
 * 簡易ルールで再現しています（入力した文章はどこにも送信されません）。
 */
import type { Category, Slot } from "./types";
import { addDays, dateOf, hourOf, weekday } from "./time";
import { FAQ, NO_BASIS, OPEN_FROM, OPEN_TO } from "./data";

/* ---------------- 個人情報を伏せる ---------------- */

export function maskPersonal(text: string, name: string): { masked: string; hits: string[] } {
  const hits: string[] = [];
  let t = text;
  const rep = (re: RegExp, label: string) => {
    if (re.test(t)) {
      hits.push(label);
      t = t.replace(re, `［${label}］`);
    }
  };
  rep(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "メールアドレス");
  rep(/0\d{1,4}-?\d{1,4}-?\d{3,4}/g, "電話番号");
  rep(/〒?\d{3}-\d{4}/g, "郵便番号");
  for (const part of name.split(/\s+/).filter((p) => p.length >= 2)) {
    const re = new RegExp(part, "g");
    if (re.test(t)) {
      if (!hits.includes("氏名")) hits.push("氏名");
      t = t.replace(re, "［氏名］");
    }
  }
  return { masked: t, hits };
}

/* ---------------- 分類 ---------------- */

const STOP = /(辞退|見送|結構です|不要です|連絡(は|も)?不要|配信停止|停止して|連絡しないで|もう連絡|興味(が|は)?(あり|ござい)ません|やめておきます|お断り)/;
const COMPLAINT = /(しつこ|迷惑|不快|苦情|何度も|勝手に|どこで(知|入手)|訴え|ふざけ|うるさ)/;
const CONSULT = /(個別に相談|相談したいこと|事情があり)/;
const SENSITIVE = /(持病|病気|病院|通院|障害|障がい|体調|うつ|メンタル|妊娠|出産|手術|療養|服薬|治療)/;
const QUESTION = /(？|\?|ですか|でしょうか|教えて|知りたい|いくら)/;
const UNDECIDED = /(未定|まだ(決|考)|すぐには|今すぐでは|検討中|情報収集|いい求人があれば|落ち着いたら|春|夏|秋|来年|半年|年明け|か月後|ヶ月後|カ月後|そのうち)/;
const INTEREST = /(お願いします|お願い致します|お願いいたします|希望します|参加します|受けたい|大丈夫です|空いて|可能です|行けます|伺います|聞いてみたい|聞きたい|面談)/;
const VAGUE = /^\s*(よろしく|宜しく)(です|お願い(します|致します|いたします))?[。！!]*\s*$/;

export type Classification = {
  category: Category;
  confidence: number;
  reason: string;
  sensitive: boolean;
  signals: string[];
};

function firstMatch(re: RegExp, text: string): string | null {
  const m = text.match(re);
  return m ? m[0] : null;
}

export function classify(text: string, hasCandidates: boolean): Classification {
  const t = text.trim();
  const sensitiveHit = firstMatch(SENSITIVE, t);
  const signals: string[] = [];
  const out = (category: Category, confidence: number, reason: string): Classification => ({
    category,
    confidence,
    reason,
    sensitive: !!sensitiveHit,
    signals,
  });

  if (!t) return out("unknown", 0.2, "本文が空です");

  const stop = firstMatch(STOP, t);
  if (stop) {
    signals.push(stop);
    return out("decline", 0.96, `「${stop}」＝辞退・停止の意思`);
  }
  const comp = firstMatch(COMPLAINT, t);
  if (comp) {
    signals.push(comp);
    return out("complaint", 0.93, `「${comp}」＝苦情の可能性`);
  }
  const consult = firstMatch(CONSULT, t);
  if (consult) {
    signals.push(consult);
    return out("complaint", 0.86, `「${consult}」＝個別の相談`);
  }
  if (VAGUE.test(t)) {
    return out("unknown", 0.45, "あいさつだけの短い返信で、意向を読み取れません");
  }

  const when = detectWhen(t);
  if (when.option !== null && hasCandidates) {
    signals.push(when.optionText!);
    return out("interview", 0.97, `「${when.optionText}」＝候補${"①②③"[when.option]}を選択`);
  }
  const isQuestion = firstMatch(QUESTION, t);
  if (when.any && !NO_BASIS.test(t)) {
    signals.push(...when.words);
    return out("interview", isQuestion ? 0.9 : 0.93, `「${when.words.join("・")}」＝日時の希望あり`);
  }
  if (isQuestion) {
    signals.push(isQuestion);
    const topics = FAQ.filter((f) => f.match.test(t)).map((f) => f.topic);
    const nb = firstMatch(NO_BASIS, t);
    return out("question", 0.9, `「${isQuestion}」＝質問${topics.length ? `（${topics.join("・")}）` : nb ? `（${nb}）` : ""}`);
  }
  const und = firstMatch(UNDECIDED, t);
  if (und) {
    signals.push(und);
    return out("undecided", 0.91, `「${und}」＝転職時期は未定`);
  }
  const intr = firstMatch(INTEREST, t);
  if (intr) {
    signals.push(intr);
    return out("interview", 0.84, `「${intr}」＝面談の意向あり（日時の指定なし）`);
  }
  return out("unknown", 0.38, "当てはまる分類がなく、意向を読み取れません");
}

/** 予約済みの方からの変更・キャンセルの連絡 */
export const CANCEL = /(キャンセル|変更したい|変更でき|変更をお願い|行けなくな|参加できなくな|都合が悪くな|急用|別の日)/;

export function sensitiveWord(text: string): string | null {
  return firstMatch(SENSITIVE, text);
}

/* ---------------- 日時の読み取り ---------------- */

type Detected = { option: number | null; optionText?: string; any: boolean; words: string[] };

const OPTION_RE: [RegExp, number][] = [
  [/①|[1１]\s*(番|つ目|個目)|一(番目|つ目)|最初/, 0],
  [/②|[2２]\s*(番|つ目|個目)|二(番目|つ目)|真ん中/, 1],
  [/③|[3３]\s*(番|つ目|個目)|三(番目|つ目)|最後/, 2],
];

const DAY_WORDS = /(今日|本日|明日|明後日|あさって|今週|来週|再来週|週末|平日|土日|[月火水木金土日]曜|\d{1,2}月\d{1,2}日|\d{1,2}\/\d{1,2}|\d{1,2}日)/g;
const HOUR_WORDS = /(午前|午後|朝|昼|お昼|夕方|夜|ランチ|(\d{1,2})\s*(時|:|：)(\d{2}|半)?(以降|から|まで|以前)?)/g;

function detectWhen(text: string): Detected {
  for (const [re, idx] of OPTION_RE) {
    const m = text.match(re);
    if (m) return { option: idx, optionText: m[0], any: true, words: [m[0]] };
  }
  const words = [...(text.match(DAY_WORDS) ?? []), ...(text.match(HOUR_WORDS) ?? [])];
  return { option: null, any: words.length > 0, words: [...new Set(words)] };
}

export type When =
  | { kind: "option"; index: number; text: string }
  | { kind: "exact"; slot: Slot; text: string }
  | { kind: "range"; days: string[]; from: number; to: number; text: string }
  | null;

const WD_CHARS = "日月火水木金土";

/** 「来週の夜」「木曜の12時」などを、面談枠の条件に置き換える */
export function parseWhen(text: string, now: string): When {
  const det = detectWhen(text);
  if (det.option !== null) return { kind: "option", index: det.option, text: det.optionText! };
  if (!det.any) return null;

  const today = dateOf(now);
  const tomorrow = addDays(today, 1);
  const wdToday = weekday(today);
  const mondayNext = addDays(today, ((8 - wdToday) % 7) || 7);
  let days: string[] = [];
  let explicitDays = false;

  const range = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));

  if (/再来週/.test(text)) {
    days = range(addDays(mondayNext, 7), 6);
    explicitDays = true;
  } else if (/来週/.test(text)) {
    days = range(mondayNext, 6);
    explicitDays = true;
  } else if (/今週/.test(text)) {
    days = range(tomorrow, Math.max(0, 6 - wdToday));
    explicitDays = true;
  }
  if (/明後日|あさって/.test(text)) {
    days = [addDays(today, 2)];
    explicitDays = true;
  } else if (/明日/.test(text)) {
    days = [tomorrow];
    explicitDays = true;
  } else if (/今日|本日/.test(text)) {
    days = [today];
    explicitDays = true;
  }

  const md = text.match(/(\d{1,2})月(\d{1,2})日/) ?? text.match(/(\d{1,2})\/(\d{1,2})/);
  if (md) {
    const y = Number(today.slice(0, 4));
    const mm = Number(md[1]);
    const dd = Number(md[2]);
    const cand = `${mm < Number(today.slice(5, 7)) ? y + 1 : y}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    days = [cand];
    explicitDays = true;
  } else {
    const d = text.match(/(?<![月\d])(\d{1,2})日/);
    if (d) {
      const dd = Number(d[1]);
      let cand = `${today.slice(0, 8)}${String(dd).padStart(2, "0")}`;
      if (cand < today) {
        const nm = addDays(`${today.slice(0, 8)}28`, 7);
        cand = `${nm.slice(0, 8)}${String(dd).padStart(2, "0")}`;
      }
      days = [cand];
      explicitDays = true;
    }
  }

  const wds = [...text.matchAll(/([月火水木金土日])曜/g)].map((m) => WD_CHARS.indexOf(m[1]));
  if (wds.length) {
    const base = explicitDays && days.length > 1 ? days : range(tomorrow, 7);
    days = base.filter((d) => wds.includes(weekday(d)));
    explicitDays = true;
  }
  if (/平日/.test(text)) {
    days = (explicitDays ? days : range(tomorrow, 7)).filter((d) => weekday(d) >= 1 && weekday(d) <= 5);
    explicitDays = true;
  }
  if (/土日|週末/.test(text)) {
    days = (explicitDays && days.length > 1 ? days : range(tomorrow, 7)).filter((d) => weekday(d) === 6 || weekday(d) === 0);
    explicitDays = true;
  }

  // 時間帯
  let from = OPEN_FROM;
  let to = OPEN_TO + 1;
  let exactHour: number | null = null;
  const hm = text.match(/(午前|午後)?\s*(\d{1,2})\s*(時|:|：)(\d{2}|半)?\s*(以降|から|まで|以前)?/);
  if (hm) {
    let h = Number(hm[2]);
    if (hm[1] === "午後" && h < 12) h += 12;
    if (!hm[1] && h >= 1 && h <= 8) h += 12; // 「7時」は夜の19時とみなす
    if (hm[5] === "以降" || hm[5] === "から") {
      from = h;
    } else if (hm[5] === "まで" || hm[5] === "以前") {
      to = h;
    } else {
      exactHour = h;
    }
  } else if (/夜/.test(text)) {
    from = 18;
  } else if (/夕方/.test(text)) {
    from = 17;
    to = 19;
  } else if (/昼|お昼|ランチ/.test(text)) {
    from = 12;
    to = 14;
  } else if (/午前|朝/.test(text)) {
    from = OPEN_FROM;
    to = 12;
  } else if (/午後/.test(text)) {
    from = 13;
    to = 18;
  }

  if (!explicitDays) days = range(tomorrow, 7);
  days = days.filter((d) => d >= today && weekday(d) !== 0);
  if (days[0] === today) {
    const h = hourOf(now);
    from = Math.max(from, Math.min(h + 2, OPEN_TO + 1));
  }

  const label = det.words.join("・");
  if (exactHour !== null && days.length === 1) return { kind: "exact", slot: { date: days[0], hour: exactHour }, text: label };
  if (exactHour !== null) return { kind: "range", days, from: exactHour, to: exactHour + 1, text: label };
  return { kind: "range", days, from, to, text: label };
}

/* ---------------- 転職時期（時期待ちリスト） ---------------- */

export function parseWaitPeriod(text: string, now: string): { notify: string; label: string } {
  const y = Number(now.slice(0, 4));
  const m = Number(now.slice(5, 7));
  const month = (target: number) => {
    const yy = target <= m ? y + 1 : y;
    return { yy, mm: target };
  };
  let t: { yy: number; mm: number } | null = null;
  if (/春/.test(text)) t = month(3);
  else if (/夏/.test(text)) t = month(6);
  else if (/秋/.test(text)) t = month(9);
  else if (/年明け|来年/.test(text)) t = { yy: y + 1, mm: 1 };
  else if (/半年/.test(text)) t = { yy: m + 6 > 12 ? y + 1 : y, mm: ((m + 6 - 1) % 12) + 1 };
  else {
    const km = text.match(/(\d{1,2})\s*(か月|ヶ月|カ月)/);
    const mo = text.match(/(\d{1,2})月/);
    if (km) {
      const add = Number(km[1]);
      t = { yy: y + Math.floor((m - 1 + add) / 12), mm: ((m - 1 + add) % 12) + 1 };
    } else if (mo) t = month(Number(mo[1]));
  }
  if (!t) {
    const add = 3;
    t = { yy: y + Math.floor((m - 1 + add) / 12), mm: ((m - 1 + add) % 12) + 1 };
  }
  // その月の2週間ほど前に担当者へお知らせする
  const first = `${t.yy}-${String(t.mm).padStart(2, "0")}-01`;
  const notify = addDays(first, -14);
  return { notify, label: `${t.yy}年${t.mm}月ごろ` };
}

/* ---------------- 質問への回答案 ---------------- */

export function draftAnswer(text: string): { parts: { topic: string; answer: string; source: string }[]; noBasis: string | null } {
  const parts = FAQ.filter((f) => f.match.test(text)).map((f) => ({ topic: f.topic, answer: f.answer, source: f.source }));
  const nb = text.match(NO_BASIS);
  return { parts, noBasis: nb ? nb[0] : null };
}
