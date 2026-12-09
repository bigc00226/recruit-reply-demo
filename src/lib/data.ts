/**
 * デモ用の架空データ。会社名・人名・日時・数値・URLはすべて架空です。
 */
import type { Applicant, Booking, Category, Channel, ContactChannel, Message, RuleAction, Settings, Slot, StaffId } from "./types";
import { addDays, slotLabel } from "./time";

export const COMPANY = "サンプル人材紹介";

/** 求職者が自分で日時を選べる予約ページ（架空のURL） */
export const BOOK_URL = "https://book.example.jp/sample-agent";

/* ---------------- 連絡の経路 ---------------- */

export const CHANNEL_LABEL: Record<Channel, string> = { rds: "RDS", mail: "メール", sms: "SMS", web: "予約ページ" };

/**
 * 経路ごとの受け取り方・送り方。
 * RDSは利用約款で自動巡回プログラム（RPAを含む）が禁止されているため、本文の取り込みや画面の自動操作は行わず、
 * 新着通知メールを合図に担当者へ知らせ、用意した定型文を担当者がRDSで1回送る。
 */
export const CHANNEL_HOW: Record<Channel, { in: string; out: string }> = {
  mail: { in: "Microsoft 365のメールボックスに届いた返信を自動で受信", out: "Microsoft 365から自動で送信" },
  sms: { in: "業務用携帯の今の番号に届いたSMSを自動で受信（Android端末の連携アプリ経由）", out: "同じ番号から自動で送信" },
  rds: { in: "RDSの新着通知メールだけを受信（本文は担当者がRDSで確認）", out: "用意した定型文を、担当者がRDSで送信" },
  web: { in: "予約ページでの予約を自動で受付", out: "—" },
};

export const NOTIFY_LABEL: Record<Settings["notifyTo"], string> = {
  phone: "担当者のスマホ（SMS）",
  teams: "Microsoft Teams",
  mail: "担当者のメール",
};

/* ---------------- 分類（メール・SMSで届いた返信） ---------------- */

export const CATEGORY_ORDER: Category[] = ["interview", "question", "undecided", "decline", "complaint", "unknown"];

export const CATEGORY: Record<Category, { label: string; short: string; tone: "brand" | "sky" | "slate" | "rose" | "amber" | "violet"; handling: string }> = {
  interview: { label: "面談希望・日程変更", short: "面談希望", tone: "brand", handling: "日時を読み取って予約・変更。読み取れなければ候補と予約ページを案内" },
  question: { label: "質問・条件確認", short: "質問", tone: "sky", handling: "資料に根拠のある内容だけ回答。根拠がなければ担当者へ" },
  undecided: { label: "転職時期未定", short: "時期未定", tone: "slate", handling: "保留のご案内を送り、こちらからの連絡は控える" },
  decline: { label: "辞退・停止希望", short: "辞退", tone: "violet", handling: "お礼の1通だけ送り、すべての経路の送信を停止" },
  complaint: { label: "苦情・個別相談", short: "苦情・相談", tone: "rose", handling: "自動送信を止めて担当者へ通知" },
  unknown: { label: "判断不能", short: "判断不能", tone: "amber", handling: "自動送信せず、担当者が確認" },
};

export const RULE_LABEL: Record<RuleAction, string> = {
  auto: "自動で送信",
  approve: "承認してから送信",
  human: "担当者に回す",
};

/* ---------------- 担当者と予定 ---------------- */

export const STAFF: Record<StaffId, { name: string; days: number[]; from: number; to: number; color: string }> = {
  // from〜to は面談を始められる時刻（1枠60分。to 時に始まる枠まで）
  yamamoto: { name: "山本", days: [1, 2, 3, 4, 5], from: 10, to: 19, color: "#257de0" },
  sasaki: { name: "佐々木", days: [2, 3, 4, 5, 6], from: 11, to: 20, color: "#f47230" },
  nakamura: { name: "中村", days: [1, 2, 3, 4, 5, 6], from: 13, to: 20, color: "#00b894" },
};
export const STAFF_IDS: StaffId[] = ["yamamoto", "sasaki", "nakamura"];

export const OPEN_FROM = 10;
export const OPEN_TO = 20; // 最終枠の開始時刻

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 担当者の既存の予定（社内会議・企業訪問など）。毎回同じ結果になるよう日付と時刻から決める */
export function staffBusy(staff: StaffId, date: string, hour: number): boolean {
  return hash(`${staff}|${date}|${hour}`) % 100 < 40;
}

export function staffWorks(staff: StaffId, weekdayNum: number, hour: number): boolean {
  const s = STAFF[staff];
  return s.days.includes(weekdayNum) && hour >= s.from && hour <= s.to;
}

export function meetUrl(seed: string): string {
  const h = hash(seed).toString(36).padStart(10, "x");
  return `https://meet.example.jp/${h.slice(0, 3)}-${h.slice(3, 7)}-${h.slice(7, 10)}`;
}

/* ---------------- 時刻のプリセット ---------------- */

export const CLOCK_PRESETS = [
  { id: "day", label: "平日の日中", clock: "2026-12-10T14:20", note: "担当者が在席している時間" },
  { id: "night", label: "平日の深夜", clock: "2026-12-10T23:40", note: "担当者が不在。予約ページとメール・SMSは自動で動く" },
  { id: "holiday", label: "日曜日の朝", clock: "2026-12-13T09:30", note: "休日。面談枠は月〜土" },
] as const;

export const DEFAULT_CLOCK = CLOCK_PRESETS[0].clock;

/* ---------------- 定型文 ---------------- */

const SIGN = `\n\n${COMPANY} キャリア相談窓口`;
const marks = (c: Slot[]) => c.map((s, i) => `${"①②③"[i]} ${slotLabel(s)}`).join("\n");

export const TEMPLATE_NAMES: Record<string, string> = {
  T00: "予約ページのご案内（RDSで送る定型文）",
  T01: "初回のご連絡（候補日時と予約ページ）",
  T02: "面談予約の確定",
  T03: "候補日時の再提示",
  T04: "転職時期未定の方へ（保留）",
  T05: "辞退・停止希望へのお礼",
  T06: "前日のご案内（メール）",
  T06S: "前日のご案内（SMS）",
  T07: "日程変更のご案内（予約ページ）",
  Q: "質問への回答案（AIが作成）",
};

export const tpl = {
  T00: (name: string) =>
    `${name}様\nご返信ありがとうございます。キャリアアドバイザーとのオンライン面談（30〜45分・カメラなしでも可）は、次のページから24時間いつでもご予約いただけます。\n${BOOK_URL}\nご都合のよい日時がない場合は、このメッセージでお知らせください。${SIGN}`,
  T01: (name: string, c: Slot[]) =>
    `${name}様\nお問い合わせありがとうございます。オンライン面談（30〜45分・カメラなしでも可）の候補日時をお送りします。\n${marks(c)}\nご都合のよい番号をご返信いただくか、次のページからほかの日時もお選びいただけます。\n${BOOK_URL}${SIGN}`,
  T02: (name: string, slot: Slot, staff: StaffId, url: string) =>
    `${name}様\n面談のご予約が確定しました。\n日時：${slotLabel(slot)}〜（45分程度）\n担当：キャリアアドバイザー ${STAFF[staff].name}\n参加URL：${url}\n前日にもご案内をお送りします。ご都合が悪くなった場合は、このメッセージにご返信ください。${SIGN}`,
  T02S: (slot: Slot, staff: StaffId, url: string) =>
    `【${COMPANY}】面談のご予約が確定しました。${slotLabel(slot)}〜 担当：${STAFF[staff].name} 参加URL：${url} 変更はこのSMSへの返信でも承ります。`,
  T03: (name: string, lead: string, c: Slot[]) =>
    `${name}様\n${lead}\n${marks(c)}\nご都合のよい番号をご返信ください。ほかの日時は次のページからもお選びいただけます。\n${BOOK_URL}${SIGN}`,
  T04: (name: string) =>
    `${name}様\nご返信ありがとうございます。転職の時期がお決まりでなくても、まったく問題ございません。こちらからのご連絡はいったん控えますので、お話を聞いてみたくなったときに、いつでもご連絡ください。${SIGN}`,
  T05: (name: string) =>
    `${name}様\nご返信ありがとうございます。承知いたしました。今後こちらからご連絡することはございません。またお役に立てる機会がありましたら、いつでもお声がけください。${SIGN}`,
  T06: (name: string, slot: Slot, url: string) =>
    `${name}様\n明日 ${slotLabel(slot)} から面談です。参加URL：${url}\nご都合が悪くなった場合は、このメールにご返信ください。${SIGN}`,
  T06S: (slot: Slot, url: string) => `【${COMPANY}】明日${slotLabel(slot)}から面談です。参加URL：${url} 変更はこのSMSへの返信でも承ります。`,
  T07: (name: string, lead: string) =>
    `${name}様\nご連絡ありがとうございます。${lead}お手数ですが、次のページから新しい日時をお選びください。\n${BOOK_URL}${SIGN}`,
};

/* ---------------- 質問への回答の根拠（よくある質問） ---------------- */

export const FAQ: { id: string; match: RegExp; topic: string; answer: string; source: string }[] = [
  { id: "online", match: /(オンライン|リモート面談|zoom|meet|対面|来社|カメラ)/i, topic: "面談の形式", answer: "面談はオンライン（Google Meet）またはお電話で行います。カメラはオフでも問題ございません。", source: "面談のご案内（社内資料）" },
  { id: "dress", match: /(服装|スーツ|私服)/, topic: "服装", answer: "服装は自由です。普段着のままでご参加ください。", source: "面談のご案内（社内資料）" },
  { id: "fee", match: /(費用|料金|無料|有料|お金)/, topic: "費用", answer: "ご利用はすべて無料です。求職者の方に費用が発生することはございません。", source: "サービス概要（社内資料）" },
  { id: "time", match: /(所要|何分|時間(は|って)?(どのくらい|どれくらい)|時間はかかり)/, topic: "所要時間", answer: "所要時間は30〜45分ほどです。", source: "面談のご案内（社内資料）" },
  { id: "prep", match: /(準備|持ち物|履歴書|職務経歴書)/, topic: "準備するもの", answer: "事前の準備は不要です。履歴書や職務経歴書がなくても面談できます。", source: "面談のご案内（社内資料）" },
];

/** 根拠となる資料がない質問（求人ごとの条件など）。AIは推測で答えず担当者に回す */
export const NO_BASIS = /(給与|給料|年収|月給|賞与|ボーナス|残業|休日|休み|勤務地|転勤|福利厚生|在宅|リモートワーク|テレワーク|社風|離職|選考|倍率)/;

/* ---------------- 今月の集計（架空）。デモでの操作分はこれに加算される ---------------- */

export const MEDIA_LABEL = { A: "RDS", B: "自社LP（媒体を追加した場合の例）" } as const;

export const MONTH_BASE = {
  period: "12月1日〜12月10日",
  // 段階ごとの人数。返信・案内・予約・実施は自動で集計、推薦・内定・決定は担当者が選考の進み具合を登録
  A: { replies: 18, invited: 18, booked: 12, done: 8, recommended: 5, offered: 2, hired: 1, cost: 120_000 },
  B: { replies: 3, invited: 3, booked: 2, done: 1, recommended: 1, offered: 0, hired: 0, cost: 30_000 },
  // メール・SMSで届いた返信（予約後の変更・質問など）をAIが分類した件数
  byCategory: { interview: 6, question: 5, undecided: 2, decline: 2, complaint: 1, unknown: 2 } as Record<Category, number>,
  inviteMinutes: 14, // RDSの新着から予約ページを案内するまでの平均（担当者がスマホで送信）
  beforeHours: 19, // 導入前（手作業）の、返信から日程の案内までの平均。導入前に計測しておく想定
  offHoursBookings: 7, // 夜間・休日に予約ページから入った予約
  staffSeconds: 30, // RDSの新着1件あたりの担当者の操作
};

/* ---------------- 初期データ ---------------- */

export const INITIAL_SEQ = 100;

export const SEED_BOOKINGS: Booking[] = [
  { id: "b-ino", applicantId: "a13", staff: "nakamura", slot: { date: "2026-12-10", hour: 17 }, url: meetUrl("a13"), status: "booked" },
  { id: "b-tanaka", applicantId: "a1", staff: "yamamoto", slot: { date: "2026-12-11", hour: 18 }, url: meetUrl("a1"), status: "booked" },
  { id: "b-takahashi", applicantId: "a3", staff: "sasaki", slot: { date: "2026-12-11", hour: 12 }, url: meetUrl("a3"), status: "booked" },
  { id: "b-yoshida", applicantId: "a10", staff: "nakamura", slot: { date: "2026-12-11", hour: 13 }, url: meetUrl("a10"), status: "booked" },
  { id: "b-kato", applicantId: "a9", staff: "sasaki", slot: { date: "2026-12-12", hour: 19 }, url: meetUrl("a9"), status: "booked" },
  { id: "b-watanabe", applicantId: "a5", staff: "yamamoto", slot: { date: "2026-12-14", hour: 18 }, url: meetUrl("a5"), status: "booked" },
  { id: "b-ito", applicantId: "a4", staff: "nakamura", slot: { date: "2026-12-09", hour: 19 }, url: meetUrl("a4"), status: "canceled" },
  { id: "b-aoi", applicantId: "a7", staff: "sasaki", slot: { date: "2026-12-12", hour: 18 }, url: meetUrl("a7"), status: "canceled" },
  { id: "b-yamada", applicantId: "a6", staff: "nakamura", slot: { date: "2026-12-08", hour: 19 }, url: meetUrl("a6"), status: "done" },
  { id: "b-kobayashi", applicantId: "a8", staff: "yamamoto", slot: { date: "2026-12-02", hour: 12 }, url: meetUrl("a8"), status: "done" },
];

const sys = (id: string, at: string, text: string, template?: string, channel: Channel = "mail", state: Message["state"] = "sent"): Message => ({
  id,
  at,
  from: "system",
  channel,
  text,
  template,
  state,
  scheduledFor: state === "scheduled" || state === "held" ? at : undefined,
});
const app = (id: string, at: string, text: string, channel: Channel = "mail"): Message => ({ id, at, from: "applicant", channel, text, inRds: channel === "rds" || undefined });
/** 担当者がRDSで送った定型文（システムが用意し、担当者がコピーして送信） */
const rdsSent = (id: string, at: string, name: string): Message => ({ id, at, from: "staff", channel: "rds", text: tpl.T00(name), template: "T00", state: "sent" });
/** 予約ページでの予約 */
const page = (id: string, at: string, slot: Slot, prefer: ContactChannel): Message => ({
  id,
  at,
  from: "applicant",
  channel: "web",
  text: `予約ページで ${slotLabel(slot)} を選択（ご希望の連絡方法：${prefer === "sms" ? "SMS" : "メール"}）`,
});

const PAGE_REASON = "予約ページから本人が予約（AIの判定は不要）";

export const SEED_APPLICANTS: Applicant[] = [
  {
    id: "a11",
    name: "佐藤 優花",
    media: "A",
    job: "受付・秘書",
    receivedAt: "2026-12-10T14:05",
    status: "rds",
    scoutBy: "yamamoto",
    contact: { rdsId: "RDS-1111" },
    messages: [
      app("m11-1", "2026-12-10T14:05", "【話を聞いてみたい】求人について詳しく聞きたいです。", "rds"),
      { id: "m11-2", at: "2026-12-10T14:05", from: "system", channel: "rds", text: tpl.T00("佐藤 優花"), template: "T00", state: "pending" },
    ],
  },
  {
    id: "a2",
    name: "鈴木 翔太",
    media: "A",
    job: "法人営業（物流サービス）",
    receivedAt: "2026-12-08T17:05",
    status: "invited",
    scoutBy: "sasaki",
    contact: { rdsId: "RDS-0202" },
    messages: [app("m2-1", "2026-12-08T17:05", "【話を聞いてみたい】よろしくお願いします。", "rds"), rdsSent("m2-2", "2026-12-08T17:21", "鈴木 翔太")],
  },
  {
    id: "a13",
    name: "井上 七海",
    media: "A",
    job: "介護スタッフ（日勤のみ）",
    receivedAt: "2026-12-09T15:12",
    status: "booked",
    category: "interview",
    reason: PAGE_REASON,
    staff: "nakamura",
    scoutBy: "nakamura",
    bookingId: "b-ino",
    prefer: "sms",
    contact: { email: "n.inoue@example.jp", phone: "090-0000-1313", rdsId: "RDS-1313" },
    messages: [
      app("m13-1", "2026-12-09T15:12", "【話を聞いてみたい】スカウトありがとうございます。", "rds"),
      rdsSent("m13-2", "2026-12-09T15:20", "井上 七海"),
      page("m13-3", "2026-12-09T20:31", { date: "2026-12-10", hour: 17 }, "sms"),
      sys("m13-4", "2026-12-09T20:31", "（面談予約の確定）", "T02", "sms"),
    ],
  },
  {
    id: "a1",
    name: "田中 美咲",
    media: "A",
    job: "経理事務（月次決算）",
    receivedAt: "2026-12-09T12:40",
    status: "booked",
    category: "interview",
    reason: PAGE_REASON,
    staff: "yamamoto",
    scoutBy: "yamamoto",
    bookingId: "b-tanaka",
    prefer: "mail",
    contact: { email: "m.tanaka@example.jp", phone: "090-0000-0101", rdsId: "RDS-0101" },
    messages: [
      app("m1-1", "2026-12-09T12:40", "【話を聞いてみたい】一度お話を伺いたいです。", "rds"),
      rdsSent("m1-2", "2026-12-09T12:52", "田中 美咲"),
      page("m1-3", "2026-12-09T22:31", { date: "2026-12-11", hour: 18 }, "mail"),
      sys("m1-4", "2026-12-09T22:31", "（面談予約の確定）", "T02"),
      sys("m1-5", "2026-12-10T18:00", tpl.T06("田中 美咲", { date: "2026-12-11", hour: 18 }, meetUrl("a1")), "T06", "mail", "scheduled"),
    ],
  },
  {
    id: "a9",
    name: "加藤 真由",
    media: "A",
    job: "一般事務",
    receivedAt: "2026-12-09T18:10",
    status: "booked",
    category: "interview",
    reason: "担当者が不在の深夜に、予約ページから本人が予約",
    staff: "sasaki",
    scoutBy: "sasaki",
    bookingId: "b-kato",
    prefer: "sms",
    contact: { email: "m.kato@example.jp", phone: "090-0000-0909", rdsId: "RDS-0909" },
    messages: [
      app("m9-1", "2026-12-09T18:10", "【話を聞いてみたい】夜分にすみません、面談をお願いしたいです。", "rds"),
      rdsSent("m9-2", "2026-12-09T18:24", "加藤 真由"),
      page("m9-3", "2026-12-09T23:47", { date: "2026-12-12", hour: 19 }, "sms"),
      { id: "m9-4", at: "2026-12-09T23:47", from: "system", channel: "sms", text: "（SMSで予約確定を送信）送信に失敗しました：番号に届かなかったため、メールで送り直します", state: "held" },
      sys("m9-5", "2026-12-09T23:48", "（面談予約の確定）", "T02"),
      sys("m9-6", "2026-12-11T18:00", tpl.T06("加藤 真由", { date: "2026-12-12", hour: 19 }, meetUrl("a9")), "T06", "mail", "scheduled"),
    ],
  },
  {
    id: "a5",
    name: "渡辺 さくら",
    media: "A",
    job: "人事・労務",
    receivedAt: "2026-12-09T10:30",
    status: "approval",
    category: "question",
    confidence: 0.91,
    reason: "「オンラインですか」「服装は」＝面談についての質問",
    staff: "yamamoto",
    scoutBy: "yamamoto",
    bookingId: "b-watanabe",
    prefer: "mail",
    contact: { email: "s.watanabe@example.jp", rdsId: "RDS-0505" },
    messages: [
      app("m5-0", "2026-12-09T10:30", "【少し興味がある】スカウトありがとうございます。", "rds"),
      rdsSent("m5-01", "2026-12-09T10:45", "渡辺 さくら"),
      page("m5-02", "2026-12-09T12:10", { date: "2026-12-14", hour: 18 }, "mail"),
      sys("m5-03", "2026-12-09T12:10", "（面談予約の確定）", "T02"),
      app("m5-1", "2026-12-10T13:58", "面談はオンラインですか？服装は自由でしょうか。", "mail"),
      {
        id: "m5-2",
        at: "2026-12-10T14:00",
        from: "system",
        channel: "mail",
        text: "渡辺 さくら様\nご質問ありがとうございます。\n面談はオンライン（Google Meet）またはお電話で行います。カメラはオフでも問題ございません。\n服装は自由です。普段着のままでご参加ください。\n\nサンプル人材紹介 キャリア相談窓口",
        template: "Q",
        state: "pending",
      },
      sys("m5-3", "2026-12-13T18:00", tpl.T06("渡辺 さくら", { date: "2026-12-14", hour: 18 }, meetUrl("a5")), "T06", "mail", "scheduled"),
    ],
  },
  {
    id: "a3",
    name: "高橋 結衣",
    media: "A",
    job: "医療事務（クリニック）",
    receivedAt: "2026-12-09T09:00",
    status: "review",
    category: "interview",
    confidence: 0.84,
    sensitive: true,
    reason: "健康に関する記載あり。AIは判断に使わず担当者へ",
    stopped: true,
    staff: "sasaki",
    scoutBy: "sasaki",
    bookingId: "b-takahashi",
    prefer: "mail",
    contact: { email: "y.takahashi@example.jp", rdsId: "RDS-0303" },
    messages: [
      app("m3-0", "2026-12-09T09:00", "【話を聞いてみたい】よろしくお願いいたします。", "rds"),
      rdsSent("m3-01", "2026-12-09T09:20", "高橋 結衣"),
      page("m3-02", "2026-12-09T19:40", { date: "2026-12-11", hour: 12 }, "mail"),
      sys("m3-03", "2026-12-09T19:40", "（面談予約の確定）", "T02"),
      app("m3-1", "2026-12-10T10:18", "面談は受けたいのですが、持病の通院があり平日の昼は難しいかもしれません。", "mail"),
      sys("m3-2", "2026-12-10T18:00", tpl.T06("高橋 結衣", { date: "2026-12-11", hour: 12 }, meetUrl("a3")), "T06", "mail", "held"),
    ],
  },
  {
    id: "a10",
    name: "吉田 陸",
    media: "A",
    job: "ルート営業",
    receivedAt: "2026-12-09T16:00",
    status: "review",
    category: "complaint",
    confidence: 0.93,
    reason: "「どこで知った」＝個人情報の入手経路への問い合わせ（苦情の可能性）",
    stopped: true,
    staff: "nakamura",
    scoutBy: "nakamura",
    bookingId: "b-yoshida",
    prefer: "sms",
    contact: { phone: "090-0000-1010", rdsId: "RDS-1010" },
    messages: [
      app("m10-0", "2026-12-09T16:00", "【話を聞いてみたい】", "rds"),
      rdsSent("m10-01", "2026-12-09T16:20", "吉田 陸"),
      page("m10-02", "2026-12-09T21:15", { date: "2026-12-11", hour: 13 }, "sms"),
      sys("m10-03", "2026-12-09T21:15", "（面談予約の確定）", "T02", "sms"),
      app("m10-1", "2026-12-10T11:30", "面談の前に、どこで私の情報を知ったのか教えてください。", "sms"),
      sys("m10-2", "2026-12-10T18:00", tpl.T06S({ date: "2026-12-11", hour: 13 }, meetUrl("a10")), "T06S", "sms", "held"),
    ],
  },
  {
    id: "a4",
    name: "伊藤 健",
    media: "A",
    job: "施工管理（住宅）",
    receivedAt: "2026-12-07T12:00",
    status: "waiting",
    category: "undecided",
    confidence: 0.93,
    reason: "「春ごろに考えたい」＝転職時期は未定",
    staff: "nakamura",
    prefer: "sms",
    contact: { phone: "090-0000-0404", rdsId: "RDS-0404" },
    messages: [
      app("m4-0", "2026-12-07T12:00", "【話を聞いてみたい】", "rds"),
      rdsSent("m4-01", "2026-12-07T12:15", "伊藤 健"),
      page("m4-02", "2026-12-07T20:00", { date: "2026-12-09", hour: 19 }, "sms"),
      sys("m4-03", "2026-12-07T20:00", "（面談予約の確定）", "T02", "sms"),
      app("m4-1", "2026-12-07T21:50", "やはり今すぐではなく、春ごろに考えたいと思っています。", "sms"),
      sys("m4-2", "2026-12-07T21:51", "（保留のご案内）", "T04", "sms"),
    ],
  },
  {
    id: "a7",
    name: "中村 葵",
    media: "A",
    job: "販売スタッフ",
    receivedAt: "2026-12-08T10:00",
    status: "stopped",
    category: "decline",
    confidence: 0.97,
    reason: "「今回は見送ります」＝辞退",
    stopped: true,
    prefer: "sms",
    contact: { phone: "090-0000-0707", rdsId: "RDS-0707" },
    messages: [
      app("m7-0", "2026-12-08T10:00", "【話を聞いてみたい】", "rds"),
      rdsSent("m7-01", "2026-12-08T10:20", "中村 葵"),
      page("m7-02", "2026-12-08T22:00", { date: "2026-12-12", hour: 18 }, "sms"),
      sys("m7-03", "2026-12-08T22:00", "（面談予約の確定）", "T02", "sms"),
      app("m7-1", "2026-12-09T09:12", "今回は見送ります。今後の連絡も不要です。", "sms"),
      sys("m7-2", "2026-12-09T09:13", "（辞退へのお礼）", "T05", "sms"),
    ],
  },
  {
    id: "a6",
    name: "山田 大輝",
    media: "A",
    job: "社内SE",
    receivedAt: "2026-12-05T08:30",
    status: "done",
    category: "interview",
    reason: PAGE_REASON,
    staff: "nakamura",
    bookingId: "b-yamada",
    prefer: "mail",
    contact: { email: "d.yamada@example.jp", rdsId: "RDS-0606" },
    messages: [
      app("m6-1", "2026-12-05T08:30", "【話を聞いてみたい】", "rds"),
      rdsSent("m6-2", "2026-12-05T09:10", "山田 大輝"),
      page("m6-3", "2026-12-05T12:02", { date: "2026-12-08", hour: 19 }, "mail"),
      sys("m6-4", "2026-12-05T12:02", "（面談予約の確定）", "T02"),
    ],
  },
  {
    id: "a8",
    name: "小林 拓海",
    media: "A",
    job: "物流管理（倉庫）",
    receivedAt: "2026-11-28T18:20",
    status: "hired",
    category: "interview",
    reason: PAGE_REASON,
    staff: "yamamoto",
    bookingId: "b-kobayashi",
    prefer: "sms",
    contact: { phone: "090-0000-0808", rdsId: "RDS-0808" },
    messages: [
      app("m8-1", "2026-11-28T18:20", "【話を聞いてみたい】", "rds"),
      rdsSent("m8-2", "2026-11-28T18:40", "小林 拓海"),
      page("m8-3", "2026-11-28T21:05", { date: "2026-12-02", hour: 12 }, "sms"),
      sys("m8-4", "2026-11-28T21:05", "（面談予約の確定）", "T02", "sms"),
    ],
  },
  {
    id: "a12",
    name: "松本 蓮",
    media: "B",
    job: "製造オペレーター",
    receivedAt: "2026-12-10T12:20",
    status: "review",
    category: "unknown",
    confidence: 0.45,
    reason: "意向を読み取れない短い返信。確信度が基準未満",
    candidates: [
      { date: "2026-12-11", hour: 19 },
      { date: "2026-12-12", hour: 18 },
      { date: "2026-12-14", hour: 13 },
    ],
    contact: { email: "r.matsumoto@example.jp" },
    messages: [
      { id: "m12-0", at: "2026-12-10T12:20", from: "applicant", channel: "web", text: "自社LPのお問い合わせフォームから送信（媒体を追加した場合の例）" },
      sys("m12-1", "2026-12-10T12:21", "（候補日時と予約ページのご案内）", "T01"),
      app("m12-2", "2026-12-10T12:44", "よろしくです", "mail"),
    ],
  },
];

export const DEFAULT_RULES: Record<Category, RuleAction> = {
  interview: "auto",
  question: "approve",
  undecided: "auto",
  decline: "auto",
  complaint: "human",
  unknown: "human",
};

export const DEFAULT_SETTINGS: Settings = {
  mode: "live",
  rules: DEFAULT_RULES,
  threshold: 0.8,
  smsQuietStart: 21,
  smsQuietEnd: 8,
  mailQuiet: false,
  mailQuietStart: 23,
  mailQuietEnd: 7,
  remindHour: 18,
  remindChannel: "prefer",
  notifyTo: "phone",
  scoutSenderFirst: true,
  assign: "least",
  dailyLimit: 5,
};

/** 体験用の応募者の名前（順番に使う） */
export const TRIAL_NAMES = ["体験 太郎", "体験 花子", "体験 一郎", "体験 さくら", "体験 健太", "体験 葵"];

export const TRIAL_JOBS = ["カスタマーサポート", "営業事務", "経理アシスタント", "店舗スタッフ", "総務", "コールセンターSV"];

/** 予約後に、メール・SMSで届く返信の例文 */
export const SAMPLE_REPLIES: { label: string; text: string; needsBooking?: boolean }[] = [
  { label: "予約の変更", text: "すみません、急用で行けなくなりました。別の日に変更できますか", needsBooking: true },
  { label: "日時を指定して変更", text: "来週の月曜の19時に変更できますか", needsBooking: true },
  { label: "あいまいな日時", text: "来週の夜なら可能です" },
  { label: "面談についての質問", text: "面談はオンラインですか？服装は自由でしょうか。" },
  { label: "求人条件の質問", text: "この求人の年収はどのくらいですか？" },
  { label: "転職時期未定", text: "やはり今すぐではなく、春ごろに考えたいです" },
  { label: "辞退・停止希望", text: "今回は見送ります。今後の連絡は不要です。" },
  { label: "苦情", text: "どこで私の情報を知ったのですか？" },
  { label: "健康に関する記載", text: "持病の通院があるので、平日の昼は難しいかもしれません" },
  { label: "意向が読み取れない", text: "よろしくです" },
];

/** RDSで届く返信の例文（システムには新着通知だけが届き、担当者がRDSで読む） */
export const SAMPLE_RDS: { label: string; text: string }[] = [
  { label: "日程を変えたい", text: "予約した日の都合が悪くなりました。日程を変えられますか。" },
  { label: "辞退", text: "申し訳ありませんが、今回は辞退させてください。" },
  { label: "お礼だけ", text: "ご案内ありがとうございます。当日よろしくお願いします。" },
];

export function nextDays(from: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(from, i));
}
