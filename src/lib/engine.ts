/**
 * 応募者対応の自動処理（デモ版）。
 * 「受信 → 個人情報を伏せる → 分類 → 日時の読み取り → 送信前の安全確認 → 空き枠の確保 → 送信」を
 * 1件ずつ純粋な関数で行い、各段階の判断を画面に出せるように steps として返す。
 */
import type { Applicant, Booking, Category, Channel, DemoState, LogKind, Message, RuleAction, Slot, StaffId } from "./types";
import {
  CATEGORY,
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
import { CANCEL, classify, draftAnswer, maskPersonal, parseWaitPeriod, parseWhen, sensitiveWord, type When } from "./nlp";
import {
  addDays,
  addHours,
  addMinutes,
  dateOf,
  dateTimeLabel,
  hourOf,
  inQuiet,
  quietEndsAt,
  slotKey,
  slotLabel,
  slotStart,
  weekday,
} from "./time";

export type StepStatus = "ok" | "info" | "warn" | "stop";

export type Step = {
  title: string;
  status: StepStatus;
  lines: string[];
  code?: string;
};

export type Outcome = { headline: string; tone: "emerald" | "amber" | "rose" | "brand" | "slate" };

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
  return slotStart(slot) >= addHours(state.clock, 2) && weekday(slot.date) !== 0 && isFree(state, slot);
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

function assignStaff(state: DemoState, slot: Slot): StaffId | null {
  const free = freeStaff(state, slot);
  if (!free.length) return null;
  if (state.settings.assign === "order") {
    const n = state.bookings.filter((b) => b.status === "booked" || b.status === "hold").length;
    const order = [...STAFF_IDS.slice(n % 3), ...STAFF_IDS.slice(0, n % 3)];
    return order.find((s) => free.includes(s)) ?? free[0];
  }
  const load = (s: StaffId) =>
    state.bookings.filter((b) => b.staff === s && (b.status === "booked" || b.status === "hold") && b.slot.date >= dateOf(state.clock)).length;
  return [...free].sort((a, b) => load(a) - load(b))[0];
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

function sentToday(a: Applicant, date: string): number {
  return a.messages.filter((m) => m.from === "system" && m.channel !== "sms" && (m.state === "sent" || m.state === "scheduled") && dateOf(m.at) === date).length;
}

/** 送信時間帯の確認。静かな時間帯なら、明けた時刻に送信予約する */
function timing(state: DemoState, channel: Channel, at: string): { ok: boolean; sendAt: string; note: string } {
  const st = state.settings;
  const h = hourOf(at);
  if (channel === "sms") {
    if (inQuiet(h, st.smsQuietStart, st.smsQuietEnd))
      return { ok: false, sendAt: quietEndsAt(at, st.smsQuietEnd), note: `SMSを控える時間帯（${st.smsQuietStart}時〜翌${st.smsQuietEnd}時）のため、${dateTimeLabel(quietEndsAt(at, st.smsQuietEnd))} に送信予約` };
    return { ok: true, sendAt: at, note: "SMSを送ってよい時間帯" };
  }
  if (st.mailQuiet && inQuiet(h, st.mailQuietStart, st.mailQuietEnd))
    return { ok: false, sendAt: quietEndsAt(at, st.mailQuietEnd), note: `深夜・早朝の送信を控える設定のため、${dateTimeLabel(quietEndsAt(at, st.mailQuietEnd))} に送信予約` };
  return { ok: true, sendAt: at, note: "メッセージ・メールは時間帯の制限なし（設定で変更できます）" };
}

/** 予約確定後のリマインドを予約する（前日18時のメール、当日3時間前のSMS） */
function scheduleReminders(state: DemoState, a: Applicant, b: Booking): [DemoState, string[]] {
  let s = state;
  const notes: string[] = [];
  const dayBefore = `${addDays(b.slot.date, -1)}T18:00`;
  if (dayBefore > s.clock) {
    [s] = addMessage(s, a.id, { at: dayBefore, from: "system", channel: "mail", text: tpl.T06(a.name, b.slot, b.url), template: "T06", state: "scheduled", scheduledFor: dayBefore });
    notes.push(`前日のご案内メール：${dateTimeLabel(dayBefore)}`);
  }
  let smsAt = addHours(slotStart(b.slot), -3);
  const st = s.settings;
  if (inQuiet(hourOf(smsAt), st.smsQuietStart, st.smsQuietEnd)) smsAt = quietEndsAt(smsAt, st.smsQuietEnd);
  if (smsAt > s.clock && smsAt < slotStart(b.slot)) {
    [s] = addMessage(s, a.id, { at: smsAt, from: "system", channel: "sms", text: tpl.T07(b.slot), template: "T07", state: "scheduled", scheduledFor: smsAt });
    notes.push(`当日のご案内SMS：${dateTimeLabel(smsAt)}`);
  }
  return [s, notes];
}

function firstContactAt(a: Applicant): string | undefined {
  return a.messages.find((m) => m.template === "T01")?.at;
}

/* ---------------- 体験用の応募者を作る ---------------- */

export function createTrialApplicant(state: DemoState): [DemoState, string] {
  const n = state.applicants.filter((a) => a.isTrial).length;
  const [s0, id] = nextId(state, "t");
  let s = s0;
  const name = TRIAL_NAMES[n % TRIAL_NAMES.length];
  const job = TRIAL_JOBS[n % TRIAL_JOBS.length];
  const receivedAt = addMinutes(s.clock, -3);
  const candidates = findSlots(s);
  const a: Applicant = {
    id,
    name,
    media: "A",
    job,
    receivedAt,
    status: "proposed",
    category: "interview",
    confidence: 0.9,
    reason: "「話を聞いてみたい」＝面談の意向あり",
    candidates,
    followStep: 0,
    followNext: addHours(addMinutes(s.clock, -1), s.settings.followHours[0]),
    isTrial: true,
    messages: [],
  };
  s = { ...s, applicants: [a, ...s.applicants] };
  [s] = addMessage(s, id, { at: receivedAt, from: "applicant", channel: "media", text: "スカウトを拝見しました。話を聞いてみたいです。" });
  [s] = addMessage(s, id, { at: addMinutes(s.clock, -1), from: "system", channel: "media", text: tpl.T01(name, candidates), template: "T01", state: "sent" });
  s = log(s, "send", `${name}さんに候補日時を3つ提示（T01）。返信から2分`, id, addMinutes(s.clock, -1));
  return [s, id];
}

/* ---------------- 返信を処理する ---------------- */

export type ProcessResult = { state: DemoState; steps: Step[]; outcome: Outcome };

export function processReply(state: DemoState, applicantId: string, text: string, opts: { conflict?: boolean } = {}): ProcessResult {
  let s = state;
  const steps: Step[] = [];
  const a0 = getApplicant(s, applicantId);
  if (!a0) return { state, steps, outcome: { headline: "応募者が見つかりません", tone: "rose" } };
  const now = s.clock;
  const replyAt = addMinutes(now, 1);

  // 1. 受信
  [s] = addMessage(s, applicantId, { at: now, from: "applicant", channel: "media", text });
  steps.push({
    title: "返信を受信",
    status: "ok",
    lines: [`${dateTimeLabel(now)}　媒体Aのメッセージ（${a0.name}さん）`, "本番では、媒体の連携方法（公式連携・通知メールなど）に合わせて取り込みます"],
  });

  // 2. 個人情報を伏せる
  const { masked, hits } = maskPersonal(text, a0.name);
  steps.push({
    title: "個人情報を伏せてAIへ渡す",
    status: "ok",
    lines: [hits.length ? `伏せた項目：${hits.join("・")}` : "伏せる項目はありませんでした（氏名・電話番号・メールアドレスは自動で伏せます）", "AIに渡すのは返信の本文だけです"],
    code: masked,
  });

  // 3. 分類
  let c = classify(text, !!a0.candidates?.length);
  const activeBooking = s.bookings.find((b) => b.applicantId === applicantId && (b.status === "booked" || b.status === "hold"));
  const cancelHit = activeBooking && c.category !== "decline" && c.category !== "complaint" ? text.match(CANCEL) : null;
  if (cancelHit) c = { ...c, category: "interview", confidence: 0.92, reason: `「${cancelHit[0]}」＝予約の変更・キャンセル` };
  const th = s.settings.threshold;
  steps.push({
    title: "意向を分類",
    status: c.confidence >= th ? "ok" : "warn",
    lines: [`分類：${CATEGORY[c.category].label}（確信度 ${Math.round(c.confidence * 100)}%）`, `根拠：${c.reason}`, `この分類の扱い：${CATEGORY[c.category].handling}`],
  });
  s = updateApplicant(s, applicantId, { category: c.category, confidence: c.confidence, reason: c.reason, sensitive: c.sensitive || a0.sensitive });
  s = log(s, "classify", `${a0.name}さんの返信を「${CATEGORY[c.category].label}」に分類（確信度${Math.round(c.confidence * 100)}%）`, applicantId);

  // 4. 自動で進めてよいか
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
    s = updateApplicant(s, applicantId, { status: "review", stopped: c.category === "complaint" || c.sensitive ? true : a0.stopped, followNext: undefined });
    s = log(s, "human", `${a0.name}さん：${c.sensitive ? "健康に関する記載あり" : CATEGORY[c.category].label}のため自動送信を止めて担当者に通知`, applicantId);
    steps.push({
      title: "担当者に通知（自動送信はしません）",
      status: "stop",
      lines: [
        "管理画面の「要確認」に入り、担当者に通知します",
        c.category === "complaint" ? "苦情の可能性があるため、この方への追客も止めました" : "担当者が内容を確認してから対応します",
        ...(c.sensitive ? ["AIが体調や病気の情報をもとに面談の可否を判断することはありません"] : []),
      ],
    });
    return {
      state: s,
      steps,
      outcome: { headline: c.sensitive ? "健康に関わる内容のため、担当者に回しました" : c.category === "complaint" ? "苦情の可能性があるため、自動送信を止めて担当者に回しました" : "意向を読み取れないため、担当者に回しました", tone: "amber" },
    };
  }

  // 分類ごとの処理
  const a = getApplicant(s, applicantId)!;
  let outcome: Outcome = { headline: "", tone: "emerald" };
  const send = (st: DemoState, channel: Channel, body: string, template: string, extra?: string[]): [DemoState, Message, string[]] => {
    const lines: string[] = [];
    let s2 = st;
    const tm = timing(s2, channel, replyAt);
    const state = rule === "approve" ? "pending" : tm.ok ? "sent" : "scheduled";
    const [s3, m] = addMessage(s2, applicantId, {
      at: state === "scheduled" ? tm.sendAt : replyAt,
      from: "system",
      channel,
      text: body,
      template,
      state,
      scheduledFor: state === "scheduled" ? tm.sendAt : undefined,
    });
    s2 = s3;
    if (state === "pending") lines.push(`定型文「${TEMPLATE_NAMES[template]}」を作成し、担当者の承認待ちにしました`);
    else if (state === "scheduled") lines.push(tm.note);
    else lines.push(`定型文「${TEMPLATE_NAMES[template]}」を送信しました（返信から1分）`);
    s2 = log(s2, state === "pending" ? "approve" : state === "scheduled" ? "hold" : "send", `${a.name}さん：${TEMPLATE_NAMES[template]}を${state === "pending" ? "作成（承認待ち）" : state === "scheduled" ? "送信予約" : "送信"}`, applicantId, replyAt);
    return [s2, m, [...lines, ...(extra ?? [])]];
  };

  const safety = (extra: string[] = []): Step => {
    const tm = timing(s, "media", replyAt);
    return {
      title: "送信前の安全確認",
      status: "ok",
      lines: [
        "停止希望・苦情・予約済みの記録がないことを、送信の直前にもう一度確認",
        "同じ内容をすでに送っていないことを確認（二重送信の防止）",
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
    if (cancelHit && activeBooking) {
      // 予約を取り消し、予定していたリマインドも止める
      s = { ...s, bookings: s.bookings.map((b) => (b.id === activeBooking.id ? { ...b, status: "canceled" } : b)) };
      s = updateApplicant(s, applicantId, (x) => ({ messages: x.messages.filter((m) => m.state !== "scheduled"), bookingId: undefined }));
      s = log(s, "book", `${a.name}さん：${slotLabel(activeBooking.slot)}の予約をキャンセル（変更の連絡を検知）`, applicantId);
      steps.push({
        title: "予約の変更・キャンセルを検知",
        status: "ok",
        lines: [`${slotLabel(activeBooking.slot)}（担当 ${STAFF[activeBooking.staff].name}）の予約を取り消し、カレンダーの枠を空けました`, "予定していた前日・当日のご案内も取り消しました"],
      });
    }
    if (cancelHit && activeBooking && (!when || when.kind === "option")) {
      alt = findSlots(s, { exclude: [activeBooking.slot] });
      lead = `${slotLabel(activeBooking.slot)}のご予約を取り消しました。ご都合のよい日時を次の候補からお選びください。`;
      steps.push({ title: "新しい候補日時を用意", status: "ok", lines: [`空き枠から：${alt.map(slotLabel).join("、")}`] });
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
      steps.push({ title: "日時を読み取り", status: "info", lines: ["日時の指定はありません。候補日時の番号でのご返信をお願いします"] });
      alt = a.candidates?.length ? a.candidates.filter((x) => bookable(s, x)) : [];
      if (alt.length < 3) alt = findSlots(s);
      lead = "ありがとうございます。次の候補日時から、ご都合のよい番号をお知らせください。";
    }

    if (target) {
      // 同時予約の競合を再現する
      if (opts.conflict) s = { ...s, extraBusy: [...s.extraBusy, slotKey(target)] };
      const staff = bookable(s, target) ? assignStaff(s, target) : null;
      if (!staff) {
        alt = findSlots(s, { days: [target.date, addDays(target.date, 1), addDays(target.date, 2), addDays(target.date, 3)], exclude: [target] });
        if (!alt.length) alt = findSlots(s, { exclude: [target] });
        lead = `${slotLabel(target)} はあいにく直前に埋まってしまいました。近い日時で次の候補をご用意しました。`;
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
        // 確保
        let bid: string;
        [s, bid] = nextId(s, "b");
        const booking: Booking = { id: bid, applicantId, staff, slot: target, url: meetUrl(bid), status: rule === "approve" ? "hold" : "booked" };
        s = { ...s, bookings: [...s.bookings, booking] };
        steps.push({
          title: "空き枠を再確認して確保",
          status: "ok",
          lines: [
            `${slotLabel(target)}：空きを再確認 → 担当 ${STAFF[staff].name}（${s.settings.assign === "least" ? "担当件数の少ない人を優先" : "順番に割り当て"}）`,
            rule === "approve" ? "承認されるまでの間、この枠を仮押さえしています（ほかの方の予約と重なりません）" : "カレンダーに登録し、面談URLを発行しました",
            `面談URL：${booking.url}`,
          ],
        });
        steps.push(safety());
        let m: Message;
        let lines: string[];
        [s, m, lines] = send(s, "media", tpl.T02(a.name, target, staff, booking.url), "T02");
        void m;
        const extra: string[] = [];
        if (rule !== "approve") {
          // 到着確認のSMS
          const tm = timing(s, "sms", replyAt);
          [s] = addMessage(s, applicantId, {
            at: tm.ok ? replyAt : tm.sendAt,
            from: "system",
            channel: "sms",
            text: `【サンプル人材紹介】面談のご予約を承りました（${slotLabel(target)}）。詳細は媒体のメッセージをご確認ください。`,
            state: tm.ok ? "sent" : "scheduled",
            scheduledFor: tm.ok ? undefined : tm.sendAt,
          });
          extra.push(tm.ok ? "到着確認のSMSも送信しました" : `到着確認のSMSは ${tm.note.replace(/^.*のため、/, "")}`);
          let notes: string[];
          [s, notes] = scheduleReminders(s, getApplicant(s, applicantId)!, booking);
          extra.push(...notes);
          s = log(s, "book", `${a.name}さんの面談を${slotLabel(target)}で予約（担当 ${STAFF[staff].name}）`, applicantId, replyAt);
        }
        s = updateApplicant(s, applicantId, {
          status: rule === "approve" ? "approval" : "booked",
          bookingId: bid,
          staff,
          followNext: undefined,
        });
        steps.push({
          title: rule === "approve" ? "送信（承認待ち）" : "送信・予約確定",
          status: rule === "approve" ? "info" : "ok",
          lines: [...lines, ...extra, rule === "approve" ? "承認されると予約が確定し、前日・当日のご案内も自動で予約されます" : "追客は自動で止めました（予約済みのため）"],
        });
        outcome =
          rule === "approve"
            ? { headline: `${slotLabel(target)} を仮押さえし、確定のご案内を承認待ちにしました`, tone: "brand" }
            : { headline: `${slotLabel(target)} で面談予約が確定しました（返信から1分）`, tone: "emerald" };
      }
    }

    if (!target) {
      steps.push(safety());
      let lines: string[];
      [s, , lines] = send(s, "media", tpl.T03(a.name, lead, alt), "T03");
      const fn = addHours(replyAt, s.settings.followHours[0]);
      s = updateApplicant(s, applicantId, { status: rule === "approve" ? "approval" : "proposed", candidates: alt, followStep: 0, followNext: fn });
      steps.push({ title: rule === "approve" ? "送信（承認待ち）" : "候補日時を再提示", status: rule === "approve" ? "info" : "ok", lines: [...lines, `返信がなければ ${dateTimeLabel(fn)} に日程確認をお送りします（返信があればその時点で中止）`] });
      outcome = { headline: rule === "approve" ? "候補日時の再提示を承認待ちにしました" : "希望に合う候補日時を3つ提示しました", tone: rule === "approve" ? "brand" : "emerald" };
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
          channel: "media",
          text: `${a.name}様\nご質問ありがとうございます。\n${partial}\n${d.noBasis ? `${d.noBasis}については、担当者が確認のうえあらためてご連絡いたします。` : ""}\n\nサンプル人材紹介 キャリア相談窓口`,
          template: "Q",
          state: "pending",
        });
      }
      s = updateApplicant(s, applicantId, { status: "review", followNext: undefined });
      s = log(s, "human", `${a.name}さん：根拠のない質問（${d.noBasis ?? "その他"}）のため担当者に回付`, applicantId);
      steps.push({ title: "担当者に回付", status: "stop", lines: ["根拠のある部分だけ回答案を作成し、残りは担当者が確認します", "求職者には推測の情報を送りません"] });
      outcome = { headline: "求人ごとの条件の質問のため、推測で答えず担当者に回しました", tone: "amber" };
    } else {
      steps.push(safety());
      const body = `${a.name}様\nご質問ありがとうございます。\n${d.parts.map((p) => p.answer).join("\n")}\nよろしければ、先にお送りした候補日時から番号をお選びください。\n\nサンプル人材紹介 キャリア相談窓口`;
      let lines: string[];
      [s, , lines] = send(s, "media", body, "Q");
      s = updateApplicant(s, applicantId, { status: rule === "approve" ? "approval" : "proposed" });
      steps.push({ title: rule === "approve" ? "回答案を承認待ちに" : "回答を送信", status: rule === "approve" ? "info" : "ok", lines: [...lines, "回答は資料に書かれている内容だけで作っています"] });
      outcome = { headline: rule === "approve" ? "根拠のある回答案を作り、担当者の承認待ちにしました" : "根拠のある内容で回答しました", tone: rule === "approve" ? "brand" : "emerald" };
    }
  } else if (c.category === "undecided") {
    const w = parseWaitPeriod(text, now);
    steps.push({ title: "転職時期を読み取り", status: "ok", lines: [`希望時期：${w.label}`, `時期待ちリストに登録し、${w.notify.replace(/^(\d+)-(\d+)-(\d+)$/, (_, y, m, d) => `${y}年${Number(m)}月${Number(d)}日`)}に担当者へお知らせします`, "求職者への自動の追客はしません"] });
    steps.push(safety());
    let lines: string[];
    [s, , lines] = send(s, "media", tpl.T04(a.name), "T04");
    s = updateApplicant(s, applicantId, { status: rule === "approve" ? "approval" : "waiting", waitUntil: w.notify, followNext: undefined });
    steps.push({ title: rule === "approve" ? "送信（承認待ち）" : "保留のご案内を送信", status: rule === "approve" ? "info" : "ok", lines: [...lines, "追客は止めました"] });
    outcome = { headline: `追客を止め、${w.label}に担当者へ知らせる「時期待ちリスト」に登録しました`, tone: "slate" };
  } else if (c.category === "decline") {
    let lines: string[] = [];
    if (rule !== "human") {
      steps.push(safety(["停止希望の方へは、このお礼の1通だけを送り、以後は一切送信しません"]));
      [s, , lines] = send(s, "media", tpl.T05(a.name), "T05");
    }
    // 予約や仮押さえがあれば取り消す
    s = { ...s, bookings: s.bookings.map((b) => (b.applicantId === applicantId && (b.status === "booked" || b.status === "hold") ? { ...b, status: "canceled" } : b)) };
    s = { ...s, applicants: s.applicants.map((x) => (x.id === applicantId ? { ...x, messages: x.messages.filter((m) => m.state !== "scheduled") } : x)) };
    s = updateApplicant(s, applicantId, { status: "stopped", stopped: true, followNext: undefined });
    s = log(s, "stop", `${a.name}さん：辞退・停止希望のため、すべてのチャネルで追客を停止`, applicantId);
    steps.push({ title: "追客を停止", status: "ok", lines: [...lines, "メッセージ・メール・SMSのすべてで、予定していた送信を取り消しました"] });
    outcome = { headline: "停止希望を受け付け、すべての追客を止めました", tone: "slate" };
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
    messages: x.messages.map((y) => (y.id === messageId ? { ...y, at: tm.ok ? s.clock : tm.sendAt, state: tm.ok ? "sent" : "scheduled", scheduledFor: tm.ok ? undefined : tm.sendAt } : y)),
  }));
  s = log(s, "approve", `${a.name}さん：担当者が「${TEMPLATE_NAMES[m.template ?? "Q"] ?? "メッセージ"}」を承認して送信`, applicantId);
  const hold = s.bookings.find((b) => b.applicantId === applicantId && b.status === "hold");
  if (hold && m.template === "T02") {
    s = { ...s, bookings: s.bookings.map((b) => (b.id === hold.id ? { ...b, status: "booked" } : b)) };
    [s] = scheduleReminders(s, getApplicant(s, applicantId)!, hold);
    s = updateApplicant(s, applicantId, { status: "booked" });
    s = log(s, "book", `${a.name}さんの面談を${slotLabel(hold.slot)}で予約（担当 ${STAFF[hold.staff].name}）`, applicantId);
  } else if (m.template === "T04") {
    s = updateApplicant(s, applicantId, { status: "waiting" });
  } else {
    s = updateApplicant(s, applicantId, (x) => ({
      status: x.candidates?.length ? "proposed" : "review",
      followNext: x.candidates?.length ? addHours(s.clock, s.settings.followHours[0]) : undefined,
    }));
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
    followNext: stopped ? undefined : x.status === "proposed" ? addHours(state.clock, state.settings.followHours[Math.min(x.followStep ?? 0, 3)]) : undefined,
    messages: stopped ? x.messages.map((m) => (m.state === "scheduled" ? { ...m, state: "held" as const } : m)) : x.messages,
  }));
  s = log(s, "stop", `${a.name}さん：担当者が自動対応を${stopped ? "停止" : "再開"}`, applicantId);
  return s;
}

export function markResolved(state: DemoState, applicantId: string): DemoState {
  const a = getApplicant(state, applicantId);
  if (!a) return state;
  let s = updateApplicant(state, applicantId, { status: a.bookingId ? "booked" : a.candidates?.length ? "proposed" : "waiting" });
  s = log(s, "human", `${a.name}さん：担当者が対応済みにしました`, applicantId);
  return s;
}

/* ---------------- 時間を進める（追客・リマインドが動く） ---------------- */

export function advanceClock(state: DemoState, to: string): { state: DemoState; events: string[] } {
  let s = { ...state };
  const from = s.clock;
  const events: string[] = [];
  if (to <= from) return { state: { ...s, clock: to }, events };

  // 予約していた送信（リマインドなど）
  for (const a of s.applicants) {
    for (const m of a.messages) {
      if (m.state === "scheduled" && m.scheduledFor && m.scheduledFor > from && m.scheduledFor <= to) {
        const blocked = a.stopped || a.status === "stopped";
        s = updateApplicant(s, a.id, (x) => ({ messages: x.messages.map((y) => (y.id === m.id ? { ...y, state: blocked ? "held" : "sent" } : y)) }));
        const name = m.template ? TEMPLATE_NAMES[m.template] : m.channel === "sms" ? "到着確認SMS" : "メッセージ";
        s = log(s, blocked ? "stop" : "remind", `${a.name}さん：${name}を${blocked ? "停止条件により送信取りやめ" : "送信"}`, a.id, m.scheduledFor);
        events.push(`${dateTimeLabel(m.scheduledFor)}　${a.name}さんに${name}を${blocked ? "送らずに止めました（停止条件）" : "送信"}`);
      }
    }
  }

  // 追客
  const hours = s.settings.followHours;
  let guard = 0;
  let changed = true;
  while (changed && guard++ < 40) {
    changed = false;
    for (const a of s.applicants) {
      if (a.status !== "proposed" || a.stopped || !a.followNext || a.followNext > to || a.followNext <= from) continue;
      const at = a.followNext;
      const step = a.followStep ?? 0;
      const base = firstContactAt(a) ?? a.receivedAt;
      let body: string;
      let template: string;
      let cands = a.candidates;
      if (step === 0) {
        body = tpl.T08(a.name);
        template = "T08";
      } else if (step === 1) {
        const snap = { ...s, clock: at };
        cands = findSlots(snap);
        body = tpl.T09(a.name, cands);
        template = "T09";
      } else if (step === 2) {
        body = tpl.T10(a.name);
        template = "T10";
      } else {
        body = tpl.T11(a.name);
        template = "T11";
      }
      const tm = timing(s, "media", at);
      [s] = addMessage(s, a.id, { at: tm.ok ? at : tm.sendAt, from: "system", channel: "media", text: body, template, state: "sent" });
      const nextStep = step + 1;
      const done = template === "T11";
      s = updateApplicant(s, a.id, {
        followStep: nextStep,
        candidates: cands,
        followNext: done ? undefined : addHours(base, hours[Math.min(nextStep, hours.length - 1)]),
        status: done ? "stopped" : "proposed",
      });
      s = log(s, "followup", `${a.name}さん：返信がないため${TEMPLATE_NAMES[template]}を送信（停止条件を直前に確認済み）`, a.id, at);
      events.push(`${dateTimeLabel(at)}　${a.name}さんに${TEMPLATE_NAMES[template]}を送信`);
      changed = true;
    }
  }
  events.sort();
  return { state: { ...s, clock: to }, events };
}
