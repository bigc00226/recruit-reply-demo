/**
 * 応募者対応の自動処理（デモ版）。
 * RDS：新着通知メールを受信 → 担当者へ通知 → 予約ページの定型文を用意 → 担当者がRDSで1回送信
 * 予約ページ：求職者が自分で日時を選ぶ → 空き枠を再確認して確保 → 確認の連絡 → 前日のご案内
 * メール・SMS：返信を受信 → 同一人物の特定 → 個人情報を伏せる → 分類 → 日時の読み取り → 安全確認 → 送信
 * 各段階の判断を画面に出せるように steps として返す（すべて純粋な関数）。
 */
import type { Applicant, ApplicantStatus, Booking, Category, Channel, ContactChannel, DemoState, LogKind, Message, RuleAction, Slot, StaffId } from "./types";
import {
  CATEGORY,
  CHANNEL_HOW,
  CHANNEL_LABEL,
  NOTIFY_LABEL,
  OPEN_FROM,
  OPEN_TO,
  STAFF,
  STAFF_IDS,
  TEMPLATE_NAMES,
  TRIAL_JOBS,
  TRIAL_NAMES,
  meetUrl,
  staffBusy,
  staffWorks,
  tpl,
} from "./data";
import { CANCEL, classify, draftAnswer, maskPersonal, parseWhen, sensitiveWord, type When } from "./nlp";
import { addDays, addMinutes, dateOf, dateTimeLabel, dayLabel, diffMinutes, hourOf, inQuiet, quietEndsAt, slotKey, slotLabel, slotStart, weekday } from "./time";

export type StepStatus = "ok" | "info" | "warn" | "stop";

export type Step = {
  title: string;
  status: StepStatus;
  lines: string[];
  code?: string;
};

export type Outcome = { headline: string; tone: "emerald" | "amber" | "rose" | "brand" | "slate" };

export type ProcessResult = { state: DemoState; steps: Step[]; outcome: Outcome };

const p2 = (n: number) => String(n).padStart(2, "0");

/* ---------------- 空き枠 ---------------- */

function occupied(state: DemoState, staff: StaffId, slot: Slot): boolean {
  return state.bookings.some(
    (b) => b.staff === staff && (b.status === "booked" || b.status === "hold") && b.slot.date === slot.date && b.slot.hour === slot.hour,
  );
}

export function freeStaff(state: DemoState, slot: Slot): StaffId[] {
  if (state.extraBusy.includes(slotKey(slot))) return [];
  const wd = weekday(slot.date);
  return STAFF_IDS.filter((s) => staffWorks(s, wd, slot.hour) && !staffBusy(s, slot.date, slot.hour) && !occupied(state, s, slot));
}

export function isFree(state: DemoState, slot: Slot): boolean {
  return freeStaff(state, slot).length > 0;
}

/** 面談は「いま」から2時間以上先の枠だけを出す */
function bookable(state: DemoState, slot: Slot): boolean {
  return slotStart(slot) >= addMinutes(state.clock, 120) && weekday(slot.date) !== 0 && isFree(state, slot);
}

const PREFERRED = [18, 19, 12, 20, 13, 17, 11, 14, 15, 16, 10];

export function findSlots(
  state: DemoState,
  opts: { days?: string[]; from?: number; to?: number; count?: number; exclude?: Slot[] } = {},
): Slot[] {
  const count = opts.count ?? 3;
  const from = opts.from ?? OPEN_FROM;
  const to = opts.to ?? OPEN_TO + 1;
  const tomorrow = addDays(dateOf(state.clock), 1);
  const days = opts.days ?? Array.from({ length: 14 }, (_, i) => addDays(tomorrow, i));
  const excluded = new Set((opts.exclude ?? []).map(slotKey));
  const hoursFor = (i: number) => {
    const rot = [...PREFERRED.slice(i % 3), ...PREFERRED.slice(0, i % 3)];
    return rot.filter((h) => h >= from && h < to);
  };
  const picked: Slot[] = [];
  // まず日をばらして1日1枠ずつ
  days.forEach((date, i) => {
    if (picked.length >= count) return;
    const h = hoursFor(i).find((hh) => !excluded.has(slotKey({ date, hour: hh })) && bookable(state, { date, hour: hh }));
    if (h !== undefined) picked.push({ date, hour: h });
  });
  // 足りなければ同じ日の別の時刻も
  if (picked.length < count) {
    for (const date of days) {
      for (const hh of hoursFor(0)) {
        if (picked.length >= count) break;
        const s = { date, hour: hh };
        if (!excluded.has(slotKey(s)) && !picked.some((p) => slotKey(p) === slotKey(s)) && bookable(state, s)) picked.push(s);
      }
    }
  }
  return picked.sort((a, b) => slotKey(a).localeCompare(slotKey(b)));
}

/** 予約ページに出す枠。RDS経由の方は、スカウトを送った担当者の空き枠だけを出す（初回面談はスカウトの送信者が原則） */
export function pageSlots(state: DemoState, a: Applicant): { date: string; hours: number[] }[] {
  const scoutOnly = state.settings.scoutSenderFirst && a.scoutBy ? a.scoutBy : null;
  const out: { date: string; hours: number[] }[] = [];
  for (let i = 0; i < 12 && out.length < 6; i++) {
    const date = addDays(dateOf(state.clock), i);
    if (weekday(date) === 0) continue;
    const hours: number[] = [];
    for (let h = OPEN_FROM; h <= OPEN_TO; h++) {
      const slot = { date, hour: h };
      if (!bookable(state, slot)) continue;
      if (scoutOnly && !freeStaff(state, slot).includes(scoutOnly)) continue;
      hours.push(h);
    }
    if (hours.length) out.push({ date, hours: hours.slice(0, 6) });
  }
  return out;
}

function assignStaff(state: DemoState, slot: Slot, scoutBy?: StaffId): { staff: StaffId; note: string } | null {
  const free = freeStaff(state, slot);
  if (!free.length) return null;
  if (scoutBy && state.settings.scoutSenderFirst) {
    if (free.includes(scoutBy)) return { staff: scoutBy, note: `RDSでスカウトを送った${STAFF[scoutBy].name}を割り当て（初回面談はスカウトの送信者が原則）` };
  }
  let staff: StaffId;
  if (state.settings.assign === "order") {
    const n = state.bookings.filter((b) => b.status === "booked" || b.status === "hold").length;
    const order = [...STAFF_IDS.slice(n % 3), ...STAFF_IDS.slice(0, n % 3)];
    staff = order.find((s) => free.includes(s)) ?? free[0];
  } else {
    const load = (s: StaffId) =>
      state.bookings.filter((b) => b.staff === s && (b.status === "booked" || b.status === "hold") && b.slot.date >= dateOf(state.clock)).length;
    staff = [...free].sort((a, b) => load(a) - load(b))[0];
  }
  const note =
    scoutBy && state.settings.scoutSenderFirst
      ? `スカウトを送った${STAFF[scoutBy].name}はこの時間が埋まっているため、${STAFF[staff].name}を割り当て（面談者が変わる可能性をスカウト文面で伝えている場合に限ります）`
      : state.settings.assign === "least"
        ? `担当 ${STAFF[staff].name}（担当件数の少ない人を優先）`
        : `担当 ${STAFF[staff].name}（順番に割り当て）`;
  return { staff, note };
}

/* ---------------- 小さな部品 ---------------- */

function nextId(state: DemoState, prefix: string): [DemoState, string] {
  const seq = state.seq + 1;
  return [{ ...state, seq }, `${prefix}${seq}`];
}

function log(state: DemoState, kind: LogKind, text: string, applicantId?: string, at?: string): DemoState {
  const [s, id] = nextId(state, "l");
  return { ...s, log: [...s.log, { id, at: at ?? s.clock, kind, applicantId, text }] };
}

function updateApplicant(state: DemoState, id: string, patch: Partial<Applicant> | ((a: Applicant) => Partial<Applicant>)): DemoState {
  return {
    ...state,
    applicants: state.applicants.map((a) => (a.id === id ? { ...a, ...(typeof patch === "function" ? patch(a) : patch) } : a)),
  };
}

function addMessage(state: DemoState, applicantId: string, msg: Omit<Message, "id">): [DemoState, Message] {
  const [s, id] = nextId(state, "m");
  const m = { ...msg, id };
  return [updateApplicant(s, applicantId, (a) => ({ messages: [...a.messages, m] })), m];
}

export function getApplicant(state: DemoState, id: string): Applicant | undefined {
  return state.applicants.find((a) => a.id === id);
}

export function activeBooking(state: DemoState, applicantId: string): Booking | undefined {
  return state.bookings.find((b) => b.applicantId === applicantId && (b.status === "booked" || b.status === "hold"));
}

/** 担当者がRDSで送る文面（用意済み・未送信） */
export function pendingRds(a: Applicant): Message | undefined {
  return a.messages.find((m) => m.channel === "rds" && m.state === "pending");
}

function sentToday(a: Applicant, date: string): number {
  return a.messages.filter((m) => m.from !== "applicant" && m.channel !== "web" && (m.state === "sent" || m.state === "scheduled") && dateOf(m.at) === date).length;
}

/**
 * この方への次の操作の時刻。デモでは時計が止まっているため、直前のやり取り（返信の1分後に送った確定の連絡など）より前にならないようにする
 */
function nowFor(state: DemoState, a: Applicant): string {
  const last = a.messages.reduce((m, x) => (x.state !== "scheduled" && x.state !== "held" && x.at > m ? x.at : m), "");
  return last > state.clock ? last : state.clock;
}

/** 担当者が不在の時間（21時〜翌8時・日曜） */
export function isOffHours(clock: string): boolean {
  return inQuiet(hourOf(clock), 21, 8) || weekday(dateOf(clock)) === 0;
}

function addBusinessDays(date: string, n: number): string {
  let d = date;
  let left = n;
  while (left > 0) {
    d = addDays(d, 1);
    const w = weekday(d);
    if (w !== 0 && w !== 6) left--;
  }
  return d;
}

function durationLabel(min: number): string {
  if (min < 1) return "1分未満";
  if (min < 60) return `${min}分`;
  const h = Math.floor(min / 60);
  return `${h}時間${min % 60 ? `${min % 60}分` : ""}`;
}

/**
 * 送信時間帯の確認。静かな時間帯なら、明けた時刻に送信予約する。
 * replyTo：求職者の操作（返信・予約）へのその場の応答かどうか（SMSでも夜間にすぐ返す）
 */
function timing(state: DemoState, channel: Channel, at: string, replyTo = false): { ok: boolean; sendAt: string; note: string } {
  const st = state.settings;
  const h = hourOf(at);
  if (channel === "rds") return { ok: true, sendAt: at, note: "RDSは担当者が送信します" };
  if (channel === "web") return { ok: true, sendAt: at, note: "" };
  if (channel === "sms") {
    if (inQuiet(h, st.smsQuietStart, st.smsQuietEnd)) {
      if (replyTo) return { ok: true, sendAt: at, note: "求職者の操作へのその場の応答のため、夜間でもすぐに送信（こちらから始める前日のご案内は夜間を避けます）" };
      return { ok: false, sendAt: quietEndsAt(at, st.smsQuietEnd), note: `SMSを控える時間帯（${st.smsQuietStart}時〜翌${st.smsQuietEnd}時）のため、${dateTimeLabel(quietEndsAt(at, st.smsQuietEnd))} に送信予約` };
    }
    return { ok: true, sendAt: at, note: "SMSを送ってよい時間帯" };
  }
  if (st.mailQuiet && inQuiet(h, st.mailQuietStart, st.mailQuietEnd))
    return { ok: false, sendAt: quietEndsAt(at, st.mailQuietEnd), note: `深夜・早朝の送信を控える設定のため、${dateTimeLabel(quietEndsAt(at, st.mailQuietEnd))} に送信予約` };
  return { ok: true, sendAt: at, note: "メールは時間帯の制限なし（設定で変更できます）" };
}

function maskEmail(e: string) {
  const [u, d] = e.split("@");
  return `${u.slice(0, 1)}***@${d}`;
}
function maskPhone(p: string) {
  return p.replace(/^(\d{3})-\d{4}-(\d{2})(\d{2})$/, "$1-****-**$3");
}

/** 返信や操作のあとに戻る、ふだんの状態 */
function restingStatus(s: DemoState, a: Applicant): ApplicantStatus {
  if (activeBooking(s, a.id)) return "booked";
  if (a.candidates?.length) return "proposed";
  if (a.messages.some((m) => (m.template === "T00" || m.template === "T07") && m.state === "sent")) return "invited";
  return "review";
}

/** 予約を取り消し、予定していた送信（前日のご案内）も取り消す */
function cancelBooking(state: DemoState, applicantId: string): [DemoState, Booking | undefined] {
  const b = activeBooking(state, applicantId);
  let s = state;
  if (b) s = { ...s, bookings: s.bookings.map((x) => (x.id === b.id ? { ...x, status: "canceled" } : x)) };
  s = updateApplicant(s, applicantId, (x) => ({ messages: x.messages.filter((m) => m.state !== "scheduled" && !(m.state === "held" && m.template?.startsWith("T06"))), bookingId: undefined }));
  return [s, b];
}

/** 前日のご案内を1回だけ予約する（経路は求職者の希望か、設定で決めた経路。当日の連絡はしない） */
function scheduleReminder(state: DemoState, a: Applicant, b: Booking): [DemoState, string[]] {
  const st = state.settings;
  const want: ContactChannel = st.remindChannel === "prefer" ? (a.prefer ?? (a.contact?.email ? "mail" : "sms")) : st.remindChannel;
  const has = (c: ContactChannel) => (c === "mail" ? !!a.contact?.email : !!a.contact?.phone);
  const ch: ContactChannel | null = has(want) ? want : has(want === "mail" ? "sms" : "mail") ? (want === "mail" ? "sms" : "mail") : null;
  if (!ch) return [state, ["連絡先がないため、前日のご案内は送りません"]];
  let at = `${addDays(b.slot.date, -1)}T${p2(st.remindHour)}:00`;
  if (ch === "sms" && inQuiet(hourOf(at), st.smsQuietStart, st.smsQuietEnd)) at = quietEndsAt(at, st.smsQuietEnd);
  if (at <= state.clock || at >= slotStart(b.slot)) return [state, ["前日のご案内の時刻を過ぎているため、送りません（予約確定の連絡だけ）"]];
  const text = ch === "sms" ? tpl.T06S(b.slot, b.url) : tpl.T06(a.name, b.slot, b.url);
  const [s] = addMessage(state, a.id, { at, from: "system", channel: ch, text, template: ch === "sms" ? "T06S" : "T06", state: "scheduled", scheduledFor: at });
  return [s, [`前日のご案内：${dateTimeLabel(at)} に${CHANNEL_LABEL[ch]}で送信予約（当日の連絡はしません）`]];
}

/* ---------------- RDS：新しい返信（体験用の応募者を作る） ---------------- */

export function receiveNewRdsReply(state: DemoState): ProcessResult & { id: string } {
  const n = state.applicants.filter((a) => a.isTrial).length;
  const [s0, id] = nextId(state, "t");
  let s = s0;
  const name = TRIAL_NAMES[n % TRIAL_NAMES.length];
  const job = TRIAL_JOBS[n % TRIAL_JOBS.length];
  const no = p2(n + 1);
  const scoutBy = STAFF_IDS[n % STAFF_IDS.length];
  const now = s.clock;
  const a: Applicant = { id, name, media: "A", job, receivedAt: now, status: "rds", scoutBy, contact: { rdsId: `RDS-T${no}` }, isTrial: true, messages: [] };
  s = { ...s, applicants: [a, ...s.applicants] };
  [s] = addMessage(s, id, { at: now, from: "applicant", channel: "rds", text: "【話を聞いてみたい】スカウトを拝見しました。詳しく聞いてみたいです。", inRds: true });
  [s] = addMessage(s, id, { at: now, from: "system", channel: "rds", text: tpl.T00(name), template: "T00", state: "pending" });
  const off = isOffHours(now);
  const notify = NOTIFY_LABEL[s.settings.notifyTo];
  s = log(s, "notify", `${name}さん：RDSの新着通知を受信 → ${notify}に通知し、予約ページの定型文を用意`, id);
  const steps: Step[] = [
    {
      title: "RDSの新着通知メールを受信",
      status: "ok",
      lines: [
        `${dateTimeLabel(now)}　Microsoft 365のメールボックスで、RDSからの新着通知を自動で受信`,
        "通知には返信の本文が含まれないため、内容は担当者がRDSで確認します（RDSの画面の自動操作や、本文の自動取り込みは行いません）",
      ],
    },
    {
      title: "担当者へすぐに通知",
      status: off ? "warn" : "ok",
      lines: [
        `${notify}に「RDSに新しい返信があります（${job}）」と通知`,
        off ? "いまは担当者が不在の時間のため、対応は翌朝になります（RDSで届いた返信だけは、この待ち時間が残ります）" : "担当者は他の業務中でも、スマホからその場で対応できます",
        `RDSのルール（5営業日以内に返信）の期限：${dayLabel(addBusinessDays(dateOf(now), 5))}`,
      ],
    },
    {
      title: "求職者の記録を作成",
      status: "ok",
      lines: [
        `通知の内容（会員ID ${a.contact?.rdsId}・求人名）で記録を作成`,
        "予約ページで電話番号・メールアドレスが入力されると、同じ方の記録にまとめます",
        "通知メールに誰からか分かる情報が含まれない場合は、担当者がRDSで確認するときに記録を作ります（実際の通知の見本で確定します）",
      ],
    },
    {
      title: "RDSで送る定型文を用意",
      status: "ok",
      lines: [
        "予約ページのURLを入れた定型文（T00）を用意しました",
        "担当者はRDSで該当の方を開き、コピーして送るだけです（1件約30秒）",
        "ガイドラインでURLを書けないのは「初回スカウト」です。返信後のメッセージに予約ページのURLを書けるかは、事務局に確認してから本番の文面を決めます",
      ],
    },
  ];
  return {
    state: s,
    id,
    steps,
    outcome: off
      ? { headline: "RDSの新着を担当者に知らせました（深夜・休日のため、定型文の送信は翌朝）", tone: "amber" }
      : { headline: "RDSの新着を担当者に知らせ、送る定型文を用意しました（担当者の操作は1回・約30秒）", tone: "brand" },
  };
}

/* ---------------- RDS：担当者が定型文を送る ---------------- */

export function sendRdsMessage(state: DemoState, applicantId: string, messageId: string): ProcessResult {
  const a = getApplicant(state, applicantId);
  const m = a?.messages.find((x) => x.id === messageId);
  if (!a || !m) return { state, steps: [], outcome: { headline: "メッセージが見つかりません", tone: "rose" } };
  const s = approveMessage(state, applicantId, messageId);
  const steps: Step[] = [];
  if (m.template === "T00" || m.template === "T07") {
    const wait = diffMinutes(a.receivedAt, s.clock);
    steps.push({
      title: "担当者がRDSで定型文を送信",
      status: "ok",
      lines: ["RDSで該当の方を開き、用意された文面を貼り付けて送信（約30秒）", ...(m.template === "T00" ? [`RDSの新着から ${durationLabel(Math.max(wait, 0))} で日程の案内が届きました（RDSの返信期限のルールも満たします）`] : [])],
    });
    steps.push({
      title: "予約ページを24時間受付",
      status: "ok",
      lines: [
        "求職者は、空き枠から自分で日時を選べます（Googleカレンダーの予定と連動）",
        a.scoutBy && s.settings.scoutSenderFirst ? `RDSのルールに合わせ、スカウトを送った${STAFF[a.scoutBy].name}の空き枠だけを表示します` : "担当者全員の空き枠を表示します",
        "ここから先は担当者の操作なしで進みます（予約の受付・カレンダー登録・確認の連絡・前日のご案内）",
      ],
    });
    steps.push({ title: "追客はしません", status: "info", lines: ["予約がない場合も、こちらから追加の連絡はしません（ご要望に合わせて、追客は対象外としています）"] });
    return { state: s, steps, outcome: { headline: "予約ページを案内しました。左の予約ページで、求職者として日時を選んでみてください", tone: "emerald" } };
  }
  steps.push({ title: "担当者がRDSで送信", status: "ok", lines: [`「${TEMPLATE_NAMES[m.template ?? ""] ?? "メッセージ"}」をRDSで送信（約30秒）`] });
  if (m.template === "T05") steps.push({ title: "すべての経路の送信を停止", status: "ok", lines: ["お礼の1通を最後に、RDS・メール・SMSのどこからも送りません"] });
  return { state: s, steps, outcome: { headline: m.template === "T05" ? "お礼を送り、すべての経路の送信を止めました" : "RDSで送信しました", tone: "slate" } };
}

/* ---------------- 予約ページ：求職者が日時を選ぶ ---------------- */

export function bookViaPage(
  state: DemoState,
  applicantId: string,
  slot: Slot,
  form: { phone?: string; email?: string; prefer: ContactChannel },
  opts: { conflict?: boolean } = {},
): ProcessResult {
  let s = state;
  const steps: Step[] = [];
  const a0 = getApplicant(s, applicantId);
  if (!a0) return { state, steps, outcome: { headline: "応募者が見つかりません", tone: "rose" } };
  const now = nowFor(s, a0);
  const off = isOffHours(now);
  const preferLabel = CHANNEL_LABEL[form.prefer];
  [s] = addMessage(s, applicantId, { at: now, from: "applicant", channel: "web", text: `予約ページで ${slotLabel(slot)} を選択（ご希望の連絡方法：${preferLabel}）` });
  steps.push({
    title: "予約ページで日時を受付",
    status: "ok",
    lines: [`${slotLabel(slot)} を選択（ご希望の連絡方法：${preferLabel}）`, off ? "担当者が不在の時間でも、そのまま受け付けます" : "24時間いつでも受け付けます"],
  });

  const contact = { ...a0.contact, phone: form.phone || a0.contact?.phone, email: form.email || a0.contact?.email };
  s = updateApplicant(s, applicantId, { contact, prefer: form.prefer });
  steps.push({
    title: "同じ求職者の記録にまとめる",
    status: "ok",
    lines: [
      `RDSの会員ID（${contact.rdsId ?? "—"}）の記録に、${[contact.phone && `電話番号（${maskPhone(contact.phone)}）`, contact.email && `メールアドレス（${maskEmail(contact.email)}）`].filter(Boolean).join("と")}をまとめました`,
      "以後、SMS・メール・RDSのどこから連絡が来ても、同じ方の履歴に入ります",
      "個人情報の取り扱いへの同意は、予約ページで受け付けています",
    ],
  });

  if (opts.conflict) s = { ...s, extraBusy: [...s.extraBusy, slotKey(slot)] };
  const assigned = bookable(s, slot) ? assignStaff(s, slot, a0.scoutBy) : null;
  if (!assigned) {
    steps.push({
      title: "空き枠を再確認",
      status: "warn",
      lines: [
        opts.conflict ? "確定の直前に、別の方が同じ枠を予約していました（同時予約を再現）" : "その時間は担当者の予定が埋まっています",
        "二重予約にならないよう、この枠は確保しません。予約ページに「別の日時をお選びください」と表示します",
      ],
    });
    s = log(s, "page", `${a0.name}さん：選んだ枠（${slotLabel(slot)}）が直前に埋まったため、予約ページで別の日時を案内`, applicantId);
    return { state: s, steps, outcome: { headline: "選んだ枠が直前に埋まったため、別の日時を選んでもらいます（二重予約は起きません）", tone: "amber" } };
  }

  const [s1, bid] = nextId(s, "b");
  s = s1;
  const booking: Booking = { id: bid, applicantId, staff: assigned.staff, slot, url: meetUrl(bid), status: "booked" };
  s = { ...s, bookings: [...s.bookings, booking] };
  steps.push({
    title: "空き枠を再確認して確保",
    status: "ok",
    lines: [`${slotLabel(slot)}：空きを再確認`, assigned.note, "Googleカレンダーに登録し、面談URLを発行しました", `面談URL：${booking.url}`],
  });

  const ch = form.prefer;
  const tm = timing(s, ch, now, true);
  [s] = addMessage(s, applicantId, {
    at: now,
    from: "system",
    channel: ch,
    text: ch === "sms" ? tpl.T02S(slot, assigned.staff, booking.url) : tpl.T02(a0.name, slot, assigned.staff, booking.url),
    template: "T02",
    state: "sent",
  });
  steps.push({
    title: "予約確定のご連絡",
    status: "ok",
    lines: [`${preferLabel}で予約確定のご連絡を送信（${ch === "sms" ? "今の業務用携帯の番号から" : "Microsoft 365から"}）`, ...(tm.note ? [tm.note] : [])],
  });

  const [s2, notes] = scheduleReminder(s, getApplicant(s, applicantId)!, booking);
  s = s2;
  steps.push({ title: "前日のご案内を予約", status: "ok", lines: notes });

  steps.push({
    title: "KPIに記録",
    status: "ok",
    lines: [`RDSの返信から予約まで：${durationLabel(Math.max(diffMinutes(a0.receivedAt, now), 0))}`, "返信・案内・予約・実施の人数は自動で集計します（推薦・内定・決定は担当者が登録）"],
  });

  s = updateApplicant(s, applicantId, { status: "booked", bookingId: bid, staff: assigned.staff, category: "interview", reason: "予約ページから本人が予約（AIの判定は不要）", candidates: undefined });
  s = log(s, "book", `${a0.name}さん：予約ページから${slotLabel(slot)}で予約（担当 ${STAFF[assigned.staff].name}・担当者の操作なし）`, applicantId);
  return { state: s, steps, outcome: { headline: `担当者の操作なしで、${slotLabel(slot)} の面談予約が確定しました`, tone: "emerald" } };
}

/* ---------------- RDS：予約後などにRDSで届いた返信 ---------------- */

export function receiveRdsNotice(state: DemoState, applicantId: string, text: string): ProcessResult {
  let s = state;
  const a0 = getApplicant(s, applicantId);
  if (!a0) return { state, steps: [], outcome: { headline: "応募者が見つかりません", tone: "rose" } };
  const now = nowFor(s, a0);
  [s] = addMessage(s, applicantId, { at: now, from: "applicant", channel: "rds", text, inRds: true });
  const scheduled = a0.messages.filter((m) => m.state === "scheduled");
  s = updateApplicant(s, applicantId, (x) => ({
    status: "rds",
    resumeStatus: x.status === "rds" ? x.resumeStatus : x.status,
    messages: x.messages.map((m) => (m.state === "scheduled" ? { ...m, state: "held" as const, heldBy: "rds" as const } : m)),
  }));
  const notify = NOTIFY_LABEL[s.settings.notifyTo];
  s = log(s, "notify", `${a0.name}さん：RDSの新着通知を受信 → ${notify}に通知し、予定していた送信を一時保留`, applicantId);
  const steps: Step[] = [
    { title: "RDSの新着通知メールを受信", status: "ok", lines: [`${dateTimeLabel(now)}　Microsoft 365で受信`, "本文は通知に含まれないため、担当者がRDSで読みます"] },
    {
      title: "同じ求職者を特定",
      status: "ok",
      lines: [`通知の会員ID（${a0.contact?.rdsId ?? "—"}）から${a0.name}さんと特定（通知に会員IDが含まれる場合）`, "通知で特定できない場合は、RDSでやり取り中の方への自動送信を、担当者が確認するまでまとめて保留します"],
    },
    {
      title: "予定している自動送信を一時保留",
      status: "ok",
      lines: scheduled.length
        ? [`${scheduled.map((m) => `${TEMPLATE_NAMES[m.template ?? ""] ?? "メッセージ"}（${dateTimeLabel(m.scheduledFor ?? m.at)}）`).join("、")}を、担当者が確認するまで保留しました`, "RDSで日程変更や辞退が届いていた場合に、行き違いの連絡を送らないためです"]
        : ["予定している自動送信はありません"],
    },
    { title: "担当者へすぐに通知", status: "ok", lines: [`${notify}に通知`, "担当者はRDSで内容を読み、「予定どおり進める」「日程を変える」「辞退・停止」から選ぶだけです"] },
  ];
  return { state: s, steps, outcome: { headline: "RDSの新着を担当者に知らせ、予定していた送信を一時保留しました", tone: "brand" } };
}

/** RDSの新着を読んだ担当者の選択 */
export function resolveRdsCheck(state: DemoState, applicantId: string, kind: "continue" | "reschedule" | "stop"): ProcessResult {
  let s = state;
  const a0 = getApplicant(s, applicantId);
  if (!a0) return { state, steps: [], outcome: { headline: "応募者が見つかりません", tone: "rose" } };
  const now = nowFor(s, a0);
  const steps: Step[] = [];
  if (kind === "continue") {
    const held = a0.messages.filter((m) => m.heldBy === "rds");
    s = updateApplicant(s, applicantId, (x) => ({
      messages: x.messages.map((m) =>
        m.heldBy === "rds" ? { ...m, heldBy: undefined, state: (m.scheduledFor ?? m.at) > now ? ("scheduled" as const) : ("sent" as const), at: (m.scheduledFor ?? m.at) > now ? m.at : now } : m,
      ),
      resumeStatus: undefined,
    }));
    s = updateApplicant(s, applicantId, (x) => ({ status: x.stopped ? "review" : (a0.resumeStatus ?? restingStatus(s, x)) }));
    s = log(s, "human", `${a0.name}さん：担当者がRDSの内容を確認し、予定どおり進めることを選択`, applicantId);
    steps.push({ title: "担当者がRDSで内容を確認", status: "ok", lines: ["「予定どおり進める」を選択（お礼や確認など、対応の必要がない返信）"] });
    steps.push({ title: "保留していた送信を再開", status: "ok", lines: held.length ? held.map((m) => `${TEMPLATE_NAMES[m.template ?? ""] ?? "メッセージ"}：${dateTimeLabel(m.scheduledFor ?? m.at)}`) : ["保留していた送信はありません"] });
    return { state: s, steps, outcome: { headline: "予定どおり進めます（保留していた送信を再開）", tone: "emerald" } };
  }
  const [s1, b] = cancelBooking(s, applicantId);
  s = s1;
  if (kind === "reschedule") {
    const lead = b ? `${slotLabel(b.slot)}のご予約を取り消しました。` : "";
    [s] = addMessage(s, applicantId, { at: now, from: "system", channel: "rds", text: tpl.T07(a0.name, lead), template: "T07", state: "pending" });
    s = updateApplicant(s, applicantId, { status: "rds", resumeStatus: undefined });
    s = log(s, "book", `${a0.name}さん：RDSで日程変更の相談 → 予約を取り消し、日程変更のご案内を用意`, applicantId);
    steps.push({ title: "担当者がRDSで内容を確認", status: "ok", lines: ["「日程を変える」を選択"] });
    steps.push({ title: "予約を取り消し", status: "ok", lines: [b ? `${slotLabel(b.slot)}（担当 ${STAFF[b.staff].name}）の予約を取り消し、カレンダーの枠を空けました` : "取り消す予約はありません", "予定していた前日のご案内も取り消しました"] });
    steps.push({ title: "RDSで送る定型文を用意", status: "ok", lines: ["予約ページのURLを入れた「日程変更のご案内」（T07）を用意しました。担当者がコピーしてRDSで送ります"] });
    return { state: s, steps, outcome: { headline: "予約を取り消し、日程変更のご案内をRDSで送る文面を用意しました", tone: "brand" } };
  }
  [s] = addMessage(s, applicantId, { at: now, from: "system", channel: "rds", text: tpl.T05(a0.name), template: "T05", state: "pending" });
  s = updateApplicant(s, applicantId, (x) => ({
    status: "stopped",
    stopped: true,
    category: "decline",
    resumeStatus: undefined,
    messages: x.messages.filter((m) => !(m.state === "held" && m.heldBy === "rds")),
  }));
  s = log(s, "stop", `${a0.name}さん：RDSで辞退・停止の申し出 → RDS・メール・SMSのすべてで送信を停止`, applicantId);
  steps.push({ title: "担当者がRDSで内容を確認", status: "ok", lines: ["「辞退・停止」を選択"] });
  steps.push({ title: "すべての経路の送信を停止", status: "ok", lines: [b ? `${slotLabel(b.slot)}の予約を取り消しました` : "予約はありません", "保留していた送信を取り消し、RDS・メール・SMSのどこからも自動では送りません"] });
  steps.push({ title: "RDSで送るお礼を用意", status: "ok", lines: ["お礼の定型文（T05）を用意しました。担当者が送ったあとも停止のままです"] });
  return { state: s, steps, outcome: { headline: "辞退を受け付け、すべての経路の送信を止めました", tone: "slate" } };
}

/* ---------------- メール・SMSで届いた返信を処理する ---------------- */

export function processReply(state: DemoState, applicantId: string, text: string, opts: { conflict?: boolean; channel?: ContactChannel } = {}): ProcessResult {
  let s = state;
  const steps: Step[] = [];
  const a0 = getApplicant(s, applicantId);
  if (!a0) return { state, steps, outcome: { headline: "応募者が見つかりません", tone: "rose" } };
  const now = nowFor(s, a0);
  const replyAt = addMinutes(now, 1);
  const channel: ContactChannel = opts.channel ?? "mail";
  const chName = CHANNEL_LABEL[channel];

  // 1. 受信
  const history = { rds: 0, mail: 0, sms: 0, web: 0 } as Record<Channel, number>;
  for (const m of a0.messages) if (m.state !== "scheduled" && m.state !== "held") history[m.channel]++;
  [s] = addMessage(s, applicantId, { at: now, from: "applicant", channel, text });
  steps.push({ title: `${chName}で返信を受信`, status: "ok", lines: [`${dateTimeLabel(now)}　${CHANNEL_HOW[channel].in}`] });

  // 2. 同一人物の特定（どの経路から来ても、同じ求職者の履歴にまとめる）
  const ct = a0.contact ?? {};
  const key = channel === "mail" && ct.email ? `送信元のメールアドレス（${maskEmail(ct.email)}）` : channel === "sms" && ct.phone ? `送信元の電話番号（${maskPhone(ct.phone)}）` : null;
  steps.push({
    title: "同じ求職者を特定して履歴をひとつに",
    status: key ? "ok" : "warn",
    lines: [
      key ? `${key}が、登録済みの${a0.name}さんと一致` : "登録済みの連絡先と一致しないため、担当者が誰からの返信かを確認します",
      `これまでのやり取り（RDS ${history.rds}件・予約ページ ${history.web}件・メール ${history.mail}件・SMS ${history.sms}件）をひとつの履歴として読み取りに使います`,
    ],
  });

  // 3. 予定している送信
  const sched = a0.messages.filter((m) => m.state === "scheduled");
  steps.push({
    title: "予定している送信を確認",
    status: "ok",
    lines: sched.length
      ? [
          `予定：${sched.map((m) => `${TEMPLATE_NAMES[m.template ?? ""] ?? "メッセージ"}（${dateTimeLabel(m.scheduledFor ?? m.at)}・${CHANNEL_LABEL[m.channel]}）`).join("、")}`,
          "返信の内容に応じて、そのまま送るか取り消すかを決めます（辞退・停止なら、すべての経路で取り消し）",
        ]
      : ["予定している送信はありません（未返信の方への追客は行わない設計です）"],
  });

  // 4. 個人情報を伏せる
  const { masked, hits } = maskPersonal(text, a0.name);
  steps.push({
    title: "個人情報を伏せてAIへ渡す",
    status: "ok",
    lines: [hits.length ? `伏せた項目：${hits.join("・")}` : "伏せる項目はありませんでした（氏名・電話番号・メールアドレスは自動で伏せます）", "AIに渡すのは返信の本文だけです"],
    code: masked,
  });

  // 5. 分類
  let c = classify(text, !!a0.candidates?.length);
  const booking0 = activeBooking(s, applicantId);
  const cancelHit = booking0 && c.category !== "decline" && c.category !== "complaint" ? text.match(CANCEL) : null;
  if (cancelHit) c = { ...c, category: "interview", confidence: 0.92, reason: `「${cancelHit[0]}」＝予約の変更・キャンセル` };
  const th = s.settings.threshold;
  steps.push({
    title: "意向を分類",
    status: c.confidence >= th ? "ok" : "warn",
    lines: [`分類：${CATEGORY[c.category].label}（確信度 ${Math.round(c.confidence * 100)}%）`, `根拠：${c.reason}`, `この分類の扱い：${CATEGORY[c.category].handling}`],
  });
  s = updateApplicant(s, applicantId, { category: c.category, confidence: c.confidence, reason: c.reason, sensitive: c.sensitive || a0.sensitive });
  s = log(s, "classify", `${a0.name}さんの返信（${chName}）を「${CATEGORY[c.category].label}」に分類（確信度${Math.round(c.confidence * 100)}%）`, applicantId);

  // 6. 自動で進めてよいか
  const ruleRaw: RuleAction = s.settings.mode === "trial" ? "approve" : s.settings.rules[c.category];
  let rule: RuleAction = ruleRaw;
  const why: string[] = [];
  if (s.settings.mode === "trial") why.push("試作モードのため、すべて担当者の承認後に送信します");
  if (c.confidence < th) {
    rule = "human";
    why.push(`確信度が基準（${Math.round(th * 100)}%）未満のため、自動送信しません`);
  }
  if (c.sensitive) {
    rule = "human";
    why.push(`健康に関する記載（「${sensitiveWord(text)}」）があるため、AIは面談可否の判断に使わず担当者に回します`);
  }
  if (a0.stopped && c.category !== "decline") {
    rule = "human";
    why.push("この応募者は自動対応を停止中のため、担当者に回します");
  }
  if (sentToday(getApplicant(s, applicantId)!, dateOf(now)) >= s.settings.dailyLimit) {
    rule = "human";
    why.push(`本日の送信が上限（${s.settings.dailyLimit}通）に達しているため、担当者に回します`);
  }
  steps.push({
    title: "自動で進めてよいかを判断",
    status: rule === "auto" ? "ok" : rule === "approve" ? "info" : "stop",
    lines: [`ルール：${CATEGORY[c.category].label} →「${rule === ruleRaw ? labelRule(ruleRaw) : `${labelRule(ruleRaw)}」のところを「${labelRule(rule)}`}」`, ...why],
  });

  // 担当者に回すだけのケース
  if (rule === "human" && c.category !== "decline") {
    const stopNow = c.category === "complaint" || c.sensitive;
    s = updateApplicant(s, applicantId, (x) => ({
      status: "review",
      stopped: stopNow ? true : a0.stopped,
      messages: stopNow ? x.messages.map((m) => (m.state === "scheduled" ? { ...m, state: "held" as const } : m)) : x.messages,
    }));
    s = log(s, "human", `${a0.name}さん：${c.sensitive ? "健康に関する記載あり" : CATEGORY[c.category].label}のため自動送信を止めて担当者に通知`, applicantId);
    steps.push({
      title: "担当者に通知（自動送信はしません）",
      status: "stop",
      lines: [
        `管理画面の「要確認」に入り、${NOTIFY_LABEL[s.settings.notifyTo]}にも通知します`,
        stopNow ? (sched.length ? "この方への自動送信を止め、予定していた前日のご案内も保留しました" : "この方への自動送信を止めました") : "担当者が内容を確認してから対応します",
        ...(c.sensitive ? ["AIが体調や病気の情報をもとに面談の可否を判断することはありません"] : []),
      ],
    });
    return {
      state: s,
      steps,
      outcome: {
        headline: c.sensitive ? "健康に関わる内容のため、担当者に回しました" : c.category === "complaint" ? "苦情・個別相談の可能性があるため、自動送信を止めて担当者に回しました" : "意向を読み取れないため、担当者に回しました",
        tone: "amber",
      },
    };
  }

  // 分類ごとの処理
  const a = getApplicant(s, applicantId)!;
  let outcome: Outcome = { headline: "", tone: "emerald" };
  const send = (st: DemoState, body: string, template: string, extra?: string[]): [DemoState, string[]] => {
    const lines: string[] = [];
    let s2 = st;
    const tm = timing(s2, channel, replyAt, true);
    const state = rule === "approve" ? "pending" : tm.ok ? "sent" : "scheduled";
    [s2] = addMessage(s2, applicantId, {
      at: state === "scheduled" ? tm.sendAt : replyAt,
      from: "system",
      channel,
      text: body,
      template,
      state,
      scheduledFor: state === "scheduled" ? tm.sendAt : undefined,
    });
    if (state === "pending") lines.push(`定型文「${TEMPLATE_NAMES[template]}」を作成し、担当者の承認待ちにしました`);
    else if (state === "scheduled") lines.push(tm.note);
    else lines.push(`定型文「${TEMPLATE_NAMES[template]}」を${chName}で送信しました（返信から1分）`);
    s2 = log(s2, state === "pending" ? "approve" : state === "scheduled" ? "hold" : "send", `${a.name}さん：${TEMPLATE_NAMES[template]}を${state === "pending" ? "作成（承認待ち）" : state === "scheduled" ? "送信予約" : `${chName}で送信`}`, applicantId, replyAt);
    return [s2, [...lines, ...(extra ?? [])]];
  };

  const safety = (extra: string[] = []): Step => {
    const tm = timing(s, channel, replyAt, true);
    return {
      title: "送信前の安全確認",
      status: "ok",
      lines: [
        "停止希望・苦情の記録が、RDS・メール・SMSのどの経路にもないことを、送信の直前にもう一度確認",
        `返信は、求職者が使った経路（${chName}）だけで送り、同じ内容をほかの経路で重ねて送りません（重複連絡の防止）`,
        `本日この方への送信：${sentToday(getApplicant(s, applicantId)!, dateOf(now))}通（上限 ${s.settings.dailyLimit}通）`,
        tm.note,
        ...extra,
      ],
    };
  };

  if (c.category === "interview") {
    const when: When = parseWhen(text, now);
    let target: Slot | null = null;
    let lead = "";
    let alt: Slot[] = [];
    const changing = !!booking0 && (!!cancelHit || when?.kind === "exact" || when?.kind === "range");
    if (changing && booking0) {
      [s] = cancelBooking(s, applicantId);
      s = log(s, "book", `${a.name}さん：${slotLabel(booking0.slot)}の予約を取り消し（変更の連絡を検知）`, applicantId);
      steps.push({
        title: "予約の変更・キャンセルを検知",
        status: "ok",
        lines: [`${slotLabel(booking0.slot)}（担当 ${STAFF[booking0.staff].name}）の予約を取り消し、カレンダーの枠を空けました`, "予定していた前日のご案内も取り消しました"],
      });
    }
    if (cancelHit && booking0 && (!when || when.kind === "option")) {
      alt = findSlots(s, { exclude: [booking0.slot] });
      lead = `${slotLabel(booking0.slot)}のご予約を取り消しました。ご都合のよい日時を次の候補からお選びください。`;
      steps.push({ title: "新しい候補日時を用意", status: "ok", lines: [`空き枠から：${alt.map(slotLabel).join("、")}`, "予約ページのURLも添えて、ほかの日時も選べるようにします"] });
    } else if (when?.kind === "option") {
      target = a.candidates?.[when.index] ?? null;
      steps.push({ title: "日時を読み取り", status: target ? "ok" : "warn", lines: [target ? `「${when.text}」→ 候補${"①②③"[when.index]}：${slotLabel(target)}` : "候補日時の記録がないため、あらためて候補を提示します"] });
    } else if (when?.kind === "exact") {
      target = when.slot;
      steps.push({ title: "日時を読み取り", status: "ok", lines: [`「${when.text}」→ ${slotLabel(target)}`] });
    } else if (when?.kind === "range") {
      alt = findSlots(s, { days: when.days, from: when.from, to: when.to });
      lead = alt.length ? `ご希望（${when.text}）に合わせて、次の日時をご用意しました。` : "";
      steps.push({
        title: "日時を読み取り",
        status: alt.length ? "ok" : "warn",
        lines: [
          `「${when.text}」→ ${when.days.length ? `${slotLabel({ date: when.days[0], hour: when.from }).replace(/ \d+:00$/, "")}〜 の ${when.from}時〜${Math.min(when.to, OPEN_TO + 1)}時` : "条件"}で空き枠を検索`,
          alt.length ? `条件に合う空き枠：${alt.map(slotLabel).join("、")}` : "条件に合う空き枠がないため、近い日時を提示します",
        ],
      });
      if (!alt.length) {
        alt = findSlots(s);
        lead = "あいにくご希望の時間帯は埋まっているため、近い日時をご用意しました。";
      }
    } else {
      steps.push({ title: "日時を読み取り", status: "info", lines: ["日時の指定はありません。候補日時と予約ページをご案内します"] });
      alt = a.candidates?.length ? a.candidates.filter((x) => bookable(s, x)) : [];
      if (alt.length < 3) alt = findSlots(s);
      lead = "ありがとうございます。次の候補日時から、ご都合のよい番号をお知らせください。";
    }

    if (target) {
      // 同時予約の競合を再現する
      if (opts.conflict) s = { ...s, extraBusy: [...s.extraBusy, slotKey(target)] };
      const assigned = bookable(s, target) ? assignStaff(s, target, a.scoutBy) : null;
      if (!assigned) {
        alt = findSlots(s, { days: [target.date, addDays(target.date, 1), addDays(target.date, 2), addDays(target.date, 3)], exclude: [target] });
        if (!alt.length) alt = findSlots(s, { exclude: [target] });
        lead = `${slotLabel(target)} はあいにく埋まってしまいました。近い日時で次の候補をご用意しました。`;
        steps.push({
          title: "空き枠を再確認",
          status: "warn",
          lines: [
            opts.conflict ? "確認の直前に、別の方が同じ枠を予約していました（同時予約を再現）" : "その時間は担当者の予定が埋まっています",
            "二重予約にならないよう、この枠は確保せず、近い日時を再提示します",
          ],
        });
        target = null;
      } else {
        let bid: string;
        [s, bid] = nextId(s, "b");
        const booking: Booking = { id: bid, applicantId, staff: assigned.staff, slot: target, url: meetUrl(bid), status: rule === "approve" ? "hold" : "booked" };
        s = { ...s, bookings: [...s.bookings, booking] };
        steps.push({
          title: "空き枠を再確認して確保",
          status: "ok",
          lines: [
            `${slotLabel(target)}：空きを再確認`,
            assigned.note,
            rule === "approve" ? "承認されるまでの間、この枠を仮押さえしています（ほかの方の予約と重なりません）" : "Googleカレンダーに登録し、面談URLを発行しました",
            `面談URL：${booking.url}`,
          ],
        });
        steps.push(safety());
        let lines: string[];
        [s, lines] = send(s, channel === "sms" ? tpl.T02S(target, assigned.staff, booking.url) : tpl.T02(a.name, target, assigned.staff, booking.url), "T02");
        const extra: string[] = [];
        if (rule !== "approve") {
          let notes: string[];
          [s, notes] = scheduleReminder(s, getApplicant(s, applicantId)!, booking);
          extra.push(...notes);
          s = log(s, "book", `${a.name}さんの面談を${slotLabel(target)}で予約（担当 ${STAFF[assigned.staff].name}）`, applicantId, replyAt);
        }
        s = updateApplicant(s, applicantId, { status: rule === "approve" ? "approval" : "booked", bookingId: bid, staff: assigned.staff, candidates: undefined });
        steps.push({
          title: rule === "approve" ? "送信（承認待ち）" : "送信・予約確定",
          status: rule === "approve" ? "info" : "ok",
          lines: [...lines, ...extra, ...(rule === "approve" ? ["承認すると予約が確定し、前日のご案内も自動で予約されます"] : [])],
        });
        outcome =
          rule === "approve"
            ? { headline: `${slotLabel(target)} を仮押さえし、確定のご案内を承認待ちにしました`, tone: "brand" }
            : { headline: `${chName}での返信から1分で、${slotLabel(target)} の面談予約が確定しました`, tone: "emerald" };
      }
    }

    if (!target) {
      steps.push(safety());
      let lines: string[];
      [s, lines] = send(s, tpl.T03(a.name, lead, alt), "T03");
      s = updateApplicant(s, applicantId, { status: rule === "approve" ? "approval" : "proposed", candidates: alt });
      steps.push({
        title: rule === "approve" ? "送信（承認待ち）" : "候補日時と予約ページを案内",
        status: rule === "approve" ? "info" : "ok",
        lines: [...lines, "返信がなくても、こちらから追加の連絡はしません"],
      });
      outcome = { headline: rule === "approve" ? "候補日時の再提示を承認待ちにしました" : `候補日時を3つと予約ページを、${chName}で案内しました`, tone: rule === "approve" ? "brand" : "emerald" };
    }
  } else if (c.category === "question") {
    const d = draftAnswer(text);
    const needHuman = !!d.noBasis || d.parts.length === 0;
    steps.push({
      title: "回答の根拠を確認",
      status: needHuman ? "warn" : "ok",
      lines: [
        ...d.parts.map((p) => `「${p.topic}」→ 根拠あり：${p.source}`),
        ...(d.noBasis ? [`「${d.noBasis}」→ 根拠となる資料がないため、AIは推測で答えません。担当者が求人票を確認して回答します`] : []),
        ...(d.parts.length === 0 && !d.noBasis ? ["根拠となる資料が見つからないため、担当者が回答します"] : []),
      ],
    });
    if (needHuman) {
      const partial = d.parts.length ? d.parts.map((p) => p.answer).join("\n") : "";
      if (partial) {
        [s] = addMessage(s, applicantId, {
          at: replyAt,
          from: "system",
          channel,
          text: `${a.name}様\nご質問ありがとうございます。\n${partial}\n${d.noBasis ? `${d.noBasis}については、担当者が確認のうえあらためてご連絡いたします。` : ""}\n\nサンプル人材紹介 キャリア相談窓口`,
          template: "Q",
          state: "pending",
        });
      }
      s = updateApplicant(s, applicantId, { status: "review" });
      s = log(s, "human", `${a.name}さん：根拠のない質問（${d.noBasis ?? "その他"}）のため担当者に回付`, applicantId);
      steps.push({ title: "担当者に回付", status: "stop", lines: ["根拠のある部分だけ回答案を作成し、残りは担当者が確認します", "求職者には推測の情報を送りません"] });
      outcome = { headline: "求人ごとの条件の質問のため、推測で答えず担当者に回しました", tone: "amber" };
    } else {
      steps.push(safety());
      const body = `${a.name}様\nご質問ありがとうございます。\n${d.parts.map((p) => p.answer).join("\n")}\n\nサンプル人材紹介 キャリア相談窓口`;
      let lines: string[];
      [s, lines] = send(s, body, "Q");
      s = updateApplicant(s, applicantId, (x) => ({ status: rule === "approve" ? "approval" : restingStatus(s, x) }));
      steps.push({ title: rule === "approve" ? "回答案を承認待ちに" : "回答を送信", status: rule === "approve" ? "info" : "ok", lines: [...lines, "回答は資料に書かれている内容だけで作っています"] });
      outcome = { headline: rule === "approve" ? "根拠のある回答案を作り、承認待ちにしました" : "根拠のある内容で回答しました", tone: rule === "approve" ? "brand" : "emerald" };
    }
  } else if (c.category === "undecided") {
    let b: Booking | undefined;
    [s, b] = cancelBooking(s, applicantId);
    steps.push({
      title: "転職時期が未定のため保留",
      status: "ok",
      lines: [b ? `${slotLabel(b.slot)}の予約と、前日のご案内を取り消しました` : "予約はありません", "こちらからの追加の連絡はしません（中長期のフォローは今回の対象外）"],
    });
    steps.push(safety());
    let lines: string[];
    [s, lines] = send(s, tpl.T04(a.name), "T04");
    s = updateApplicant(s, applicantId, { status: rule === "approve" ? "approval" : "waiting", candidates: undefined });
    steps.push({ title: rule === "approve" ? "送信（承認待ち）" : "保留のご案内を送信", status: rule === "approve" ? "info" : "ok", lines });
    outcome = { headline: "保留のご案内を送り、こちらからの連絡を止めました", tone: "slate" };
  } else if (c.category === "decline") {
    let lines: string[] = [];
    if (rule !== "human") {
      steps.push(safety(["停止希望の方へは、このお礼の1通だけを送り、以後は一切送信しません"]));
      [s, lines] = send(s, tpl.T05(a.name), "T05");
    }
    [s] = cancelBooking(s, applicantId);
    s = { ...s, bookings: s.bookings.map((b) => (b.applicantId === applicantId && b.status === "hold" ? { ...b, status: "canceled" } : b)) };
    s = updateApplicant(s, applicantId, { status: "stopped", stopped: true, candidates: undefined });
    s = log(s, "stop", `${a.name}さん：${chName}で辞退・停止希望があったため、RDS・メール・SMSのすべてで送信を停止`, applicantId);
    steps.push({ title: "すべての経路で送信を停止", status: "ok", lines: [...lines, `${chName}での申し出ですが、RDS・メール・SMSのすべてで、予定していた送信（前日のご案内を含む）を取り消しました`, "今後どの経路からも自動では送りません"] });
    outcome = { headline: `${chName}での停止希望を受け付け、すべての経路の送信を止めました`, tone: "slate" };
  }

  return { state: s, steps, outcome };
}

function labelRule(r: RuleAction) {
  return r === "auto" ? "自動で送信" : r === "approve" ? "承認してから送信" : "担当者に回す";
}

/* ---------------- 担当者の操作 ---------------- */

export function approveMessage(state: DemoState, applicantId: string, messageId: string): DemoState {
  let s = state;
  const a = getApplicant(s, applicantId);
  const m = a?.messages.find((x) => x.id === messageId);
  if (!a || !m || m.state !== "pending") return state;
  const tm = timing(s, m.channel, s.clock);
  s = updateApplicant(s, applicantId, (x) => ({
    messages: x.messages.map((y) =>
      y.id === messageId ? { ...y, from: y.channel === "rds" ? ("staff" as const) : y.from, at: tm.ok ? (y.at > s.clock ? y.at : s.clock) : tm.sendAt, state: tm.ok ? "sent" : "scheduled", scheduledFor: tm.ok ? undefined : tm.sendAt } : y,
    ),
  }));
  const tname = TEMPLATE_NAMES[m.template ?? "Q"] ?? "メッセージ";
  s = log(s, "approve", m.channel === "rds" ? `${a.name}さん：担当者が「${tname}」をRDSで送信` : `${a.name}さん：担当者が「${tname}」を承認して送信`, applicantId);
  const hold = s.bookings.find((b) => b.applicantId === applicantId && b.status === "hold");
  if (m.template === "T00" || m.template === "T07") {
    s = updateApplicant(s, applicantId, { status: "invited" });
  } else if (a.status === "stopped" || m.template === "T05") {
    s = updateApplicant(s, applicantId, { status: "stopped" });
  } else if (hold && m.template === "T02") {
    s = { ...s, bookings: s.bookings.map((b) => (b.id === hold.id ? { ...b, status: "booked" } : b)) };
    [s] = scheduleReminder(s, getApplicant(s, applicantId)!, hold);
    s = updateApplicant(s, applicantId, { status: "booked" });
    s = log(s, "book", `${a.name}さんの面談を${slotLabel(hold.slot)}で予約（担当 ${STAFF[hold.staff].name}）`, applicantId);
  } else if (m.template === "T04") {
    s = updateApplicant(s, applicantId, { status: "waiting" });
  } else {
    s = updateApplicant(s, applicantId, (x) => ({ status: restingStatus(s, x) }));
  }
  return s;
}

export function correctCategory(state: DemoState, applicantId: string, category: Category): DemoState {
  const a = getApplicant(state, applicantId);
  if (!a || !a.category || a.category === category) return state;
  let s = updateApplicant(state, applicantId, { category });
  s = { ...s, corrections: [...s.corrections, { at: s.clock, applicantId, before: a.category, after: category, text: a.messages.filter((m) => m.from === "applicant").at(-1)?.text ?? "" }] };
  s = log(s, "correct", `${a.name}さんの分類を担当者が修正：${CATEGORY[a.category].label} → ${CATEGORY[category].label}（改善用に記録）`, applicantId);
  return s;
}

export function toggleStop(state: DemoState, applicantId: string): DemoState {
  const a = getApplicant(state, applicantId);
  if (!a) return state;
  const stopped = !a.stopped;
  let s = updateApplicant(state, applicantId, (x) => ({
    stopped,
    messages: x.messages.map((m) => {
      if (stopped && m.state === "scheduled") return { ...m, state: "held" as const };
      if (!stopped && m.state === "held" && !m.heldBy && m.template && (m.scheduledFor ?? m.at) > state.clock) return { ...m, state: "scheduled" as const };
      return m;
    }),
  }));
  s = log(s, "stop", `${a.name}さん：担当者が自動対応を${stopped ? "停止" : "再開"}`, applicantId);
  return s;
}

export function markResolved(state: DemoState, applicantId: string): DemoState {
  const a = getApplicant(state, applicantId);
  if (!a) return state;
  let s = updateApplicant(state, applicantId, (x) => ({ status: x.status === "review" ? (activeBooking(state, x.id) ? "booked" : x.candidates?.length ? "proposed" : "waiting") : x.status }));
  s = log(s, "human", `${a.name}さん：担当者が対応済みにしました`, applicantId);
  return s;
}

/* ---------------- 時間を進める（予約していた送信が動く） ---------------- */

export function advanceClock(state: DemoState, to: string): { state: DemoState; events: string[] } {
  let s = { ...state };
  const from = s.clock;
  const events: string[] = [];
  if (to <= from) return { state: { ...s, clock: to }, events };

  for (const a of s.applicants) {
    for (const m of a.messages) {
      if (m.state === "scheduled" && m.scheduledFor && m.scheduledFor > from && m.scheduledFor <= to) {
        const blocked = a.stopped || a.status === "stopped";
        s = updateApplicant(s, a.id, (x) => ({ messages: x.messages.map((y) => (y.id === m.id ? { ...y, state: blocked ? "held" : "sent" } : y)) }));
        const name = m.template ? TEMPLATE_NAMES[m.template] : `${CHANNEL_LABEL[m.channel]}のメッセージ`;
        s = log(s, blocked ? "stop" : "remind", `${a.name}さん：${name}を${blocked ? "停止条件により送信取りやめ" : "送信"}（${CHANNEL_LABEL[m.channel]}）`, a.id, m.scheduledFor);
        events.push(`${dateTimeLabel(m.scheduledFor)}　${a.name}さんに${name}を${blocked ? "送らずに止めました（停止条件）" : "送信"}`);
      }
    }
  }
  events.sort();
  return { state: { ...s, clock: to }, events };
}
