/**
 * デモ用の架空データ。会社名・人名・日時・数値はすべて架空です。
 */
import type { Applicant, Booking, Category, Channel, RuleAction, Settings, Slot, StaffId } from "./types";
import { addDays, slotLabel } from "./time";

export const COMPANY = "サンプル人材紹介";

/* ---------------- 連絡の経路 ---------------- */

export const CHANNEL_LABEL: Record<Channel, string> = { rds: "RDS", mail: "メール", sms: "SMS" };

/** 経路ごとの取り込み・送信の方法。RDSは利用約款で自動巡回プログラム（RPAを含む）が禁止されているため、取り込みと送信に担当者の操作を残す */
export const CHANNEL_HOW: Record<Channel, { in: string; out: string }> = {
  mail: { in: "会社のメールアドレスに届いた返信を自動で取り込み", out: "自動で送信" },
  sms: { in: "SMS配信サービスの返信用の番号に届いた返信を自動で取り込み", out: "自動で送信" },
  rds: { in: "担当者がRDSの返信を管理画面に貼り付けて取り込み", out: "返信文を用意し、担当者がRDSに貼り付けて送信" },
};

/* ---------------- 分類 ---------------- */

export const CATEGORY_ORDER: Category[] = ["interview", "question", "undecided", "decline", "complaint", "unknown"];

export const CATEGORY: Record<Category, { label: string; short: string; tone: "brand" | "sky" | "slate" | "rose" | "amber" | "violet"; handling: string }> = {
  interview: { label: "面談希望", short: "面談希望", tone: "brand", handling: "候補日時を提示し、日程調整へ" },
  question: { label: "質問・条件確認", short: "質問", tone: "sky", handling: "根拠のある回答案を作成し、必要に応じて人が確認" },
  undecided: { label: "転職時期未定", short: "時期未定", tone: "slate", handling: "意向を確認して保留。無理な追客はしない" },
  decline: { label: "辞退・停止希望", short: "辞退", tone: "violet", handling: "追客を停止。停止希望には追加送信しない" },
  complaint: { label: "苦情・個別相談", short: "苦情・相談", tone: "rose", handling: "自動送信を停止し、担当者へ通知" },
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
  { id: "night", label: "平日の深夜", clock: "2026-12-10T23:40", note: "担当者が不在。SMSは朝まで送らない" },
  { id: "holiday", label: "日曜日の朝", clock: "2026-12-13T09:30", note: "休日。面談枠は月〜土" },
] as const;

export const DEFAULT_CLOCK = CLOCK_PRESETS[0].clock;

/* ---------------- 定型文 ---------------- */

const SIGN = `\n\n${COMPANY} キャリア相談窓口`;

export const TEMPLATE_NAMES: Record<string, string> = {
  T01: "初回のご連絡（候補日時の提示）",
  T02: "面談予約の確定",
  T03: "候補日時の再提示",
  T04: "転職時期未定の方へ（保留）",
  T05: "辞退・停止希望へのお礼",
  T06: "前日のご案内（メール）",
  T07: "当日のご案内（SMS）",
  T08: "追客1回目：日程のご確認",
  T09: "追客2回目：新しい候補日時",
  T10: "追客3回目：電話面談のご提案",
  T11: "最終のご案内",
  Q: "質問への回答案（AIが作成）",
};

export const tpl = {
  T01: (name: string, c: Slot[]) =>
    `${name}様\nご返信ありがとうございます。オンライン面談（30〜45分・カメラなしでも可）の候補日時をお送りします。\n${c
      .map((s, i) => `${"①②③"[i]} ${slotLabel(s)}`)
      .join("\n")}\nご都合のよい番号を返信いただくだけで予約が確定します。ほかの日時をご希望の場合は「来週の夜」のようにお書きください。お電話での面談も承ります。${SIGN}`,
  T02: (name: string, slot: Slot, staff: StaffId, url: string) =>
    `${name}様\n面談のご予約が確定しました。\n日時：${slotLabel(slot)}〜（45分程度）\n担当：キャリアアドバイザー ${STAFF[staff].name}\n参加URL：${url}\n前日と当日にもご案内をお送りします。ご都合が悪くなった場合は、このメッセージにご返信いただければ日程を調整します。${SIGN}`,
  T03: (name: string, lead: string, c: Slot[]) =>
    `${name}様\n${lead}\n${c.map((s, i) => `${"①②③"[i]} ${slotLabel(s)}`).join("\n")}\nご都合のよい番号をご返信ください。${SIGN}`,
  T04: (name: string) =>
    `${name}様\nご返信ありがとうございます。転職の時期がお決まりでなくても、まったく問題ございません。こちらからのご連絡はいったん控えますので、お話を聞いてみたくなったときに、いつでもこのメッセージへご返信ください。${SIGN}`,
  T05: (name: string) =>
    `${name}様\nご返信ありがとうございます。承知いたしました。今後こちらからご連絡することはございません。またお役に立てる機会がありましたら、いつでもお声がけください。${SIGN}`,
  T06: (name: string, slot: Slot, url: string) =>
    `${name}様\n明日 ${slotLabel(slot)} から面談です。参加URL：${url}\nご都合が悪くなった場合は、このメールにご返信ください。${SIGN}`,
  T07: (slot: Slot) => `【${COMPANY}】本日${slot.hour}:00から面談です。URLは前日のメールをご確認ください。変更はこのSMSに返信でも承ります。`,
  T08: (name: string) => `${name}様\n先日お送りした面談の候補日時はご覧いただけましたでしょうか。番号をご返信いただくだけで予約できます。${SIGN}`,
  T09: (name: string, c: Slot[]) =>
    `${name}様\n新しい候補日時をご用意しました。\n${c.map((s, i) => `${"①②③"[i]} ${slotLabel(s)}`).join("\n")}\nご都合のよい番号をご返信ください。${SIGN}`,
  T10: (name: string) => `${name}様\nお忙しいようでしたら、15分ほどのお電話でのご相談も可能です。ご希望の時間帯をお知らせください。${SIGN}`,
  T11: (name: string) =>
    `${name}様\nこれまでのご案内へのご返信がなかったため、こちらからのご連絡は今回で最後といたします。お話を聞いてみたくなったときは、いつでもご返信ください。${SIGN}`,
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

export const MONTH_BASE = {
  period: "12月1日〜12月10日",
  replies: { A: 80, B: 16 },
  byCategory: { interview: 52, question: 14, undecided: 11, decline: 9, complaint: 2, unknown: 8 } as Record<Category, number>,
  valid: { A: 55, B: 11 }, // 有効返信＝面談希望＋質問・条件確認（定義は要件整理で合意）
  booked: { A: 37, B: 7 },
  done: { A: 28, B: 5 },
  hired: { A: 4, B: 0 },
  cost: { A: 300_000, B: 60_000 }, // 対象期間の集客費用
  firstReplyMinutes: 2.4, // AI導入後の、返信を受けてから初回連絡までの平均
  beforeHours: 19, // 導入前（手作業）の平均。導入前に計測しておく想定
  offHours: 31, // 夜間・休日に自動で対応した件数
};

/* ---------------- 初期データ ---------------- */

export const INITIAL_SEQ = 100;

const D = "2026-12-10";

export const SEED_BOOKINGS: Booking[] = [
  { id: "b-ino", applicantId: "a13", staff: "nakamura", slot: { date: D, hour: 17 }, url: meetUrl("a13"), status: "booked" },
  { id: "b-tanaka", applicantId: "a1", staff: "yamamoto", slot: { date: "2026-12-11", hour: 18 }, url: meetUrl("a1"), status: "booked" },
  { id: "b-kato", applicantId: "a9", staff: "sasaki", slot: { date: "2026-12-12", hour: 19 }, url: meetUrl("a9"), status: "booked" },
  { id: "b-yamada", applicantId: "a6", staff: "nakamura", slot: { date: "2026-12-08", hour: 19 }, url: meetUrl("a6"), status: "done" },
  { id: "b-kobayashi", applicantId: "a8", staff: "yamamoto", slot: { date: "2026-12-02", hour: 12 }, url: meetUrl("a8"), status: "done" },
];

const sys = (id: string, at: string, text: string, template?: string, channel: Channel = "mail") => ({
  id,
  at,
  from: "system" as const,
  channel,
  text,
  template,
  state: "sent" as const,
});
const app = (id: string, at: string, text: string, channel: Channel = "mail") => ({ id, at, from: "applicant" as const, channel, text });

const cands1: Slot[] = [
  { date: "2026-12-11", hour: 18 },
  { date: "2026-12-12", hour: 19 },
  { date: "2026-12-14", hour: 12 },
];

export const SEED_APPLICANTS: Applicant[] = [
  {
    id: "a13",
    name: "井上 七海",
    media: "A",
    job: "介護スタッフ（日勤のみ）",
    receivedAt: "2026-12-09T15:12",
    status: "booked",
    category: "interview",
    confidence: 0.97,
    reason: "SMSで「②でお願いします」＝メールで送った候補②を選択",
    staff: "nakamura",
    bookingId: "b-ino",
    contact: { email: "n.inoue@example.jp", phone: "090-0000-1313", rdsId: "RDS-1313" },
    messages: [
      app("m13-1", "2026-12-09T15:12", "スカウトありがとうございます。話を聞いてみたいです。日程はメールでいただけると助かります。", "rds"),
      sys("m13-2", "2026-12-09T15:20", "（候補日時の提示）", "T01"),
      app("m13-3", "2026-12-09T20:31", "②でお願いします", "sms"),
      sys("m13-4", "2026-12-09T20:32", "（面談予約の確定）", "T02", "sms"),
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
    confidence: 0.96,
    reason: "「金曜の18時で」＝候補①と一致",
    staff: "yamamoto",
    bookingId: "b-tanaka",
    messages: [
      app("m1-1", "2026-12-09T12:40", "ご連絡ありがとうございます。一度お話を伺いたいです。"),
      sys("m1-2", "2026-12-09T12:42", "（候補日時の提示）", "T01"),
      app("m1-3", "2026-12-09T22:31", "金曜の18時でお願いします。"),
      sys("m1-4", "2026-12-09T22:33", "（面談予約の確定）", "T02"),
    ],
  },
  {
    id: "a2",
    name: "鈴木 翔太",
    media: "A",
    job: "法人営業（物流サービス）",
    receivedAt: "2026-12-08T17:05",
    status: "proposed",
    category: "interview",
    confidence: 0.9,
    reason: "「話を聞いてみたい」＝面談の意向あり",
    candidates: cands1,
    followStep: 1,
    followNext: "2026-12-10T17:16",
    contact: { email: "s.suzuki@example.jp", phone: "090-0000-0202", rdsId: "RDS-0202" },
    messages: [
      app("m2-1", "2026-12-08T17:05", "話を聞いてみたいです。", "rds"),
      { id: "m2-2", at: "2026-12-08T17:15", from: "system", channel: "sms", text: "（SMSで候補日時を送信）送信に失敗しました：番号に届かなかったため、メールで送り直します", state: "held" },
      sys("m2-3", "2026-12-08T17:16", "（候補日時の提示）", "T01"),
      sys("m2-4", "2026-12-09T17:16", "（追客1回目：日程のご確認）", "T08"),
    ],
  },
  {
    id: "a3",
    name: "高橋 結衣",
    media: "A",
    job: "医療事務（クリニック）",
    receivedAt: "2026-12-10T10:18",
    status: "review",
    category: "interview",
    confidence: 0.84,
    sensitive: true,
    reason: "健康に関する記載あり。AIは判断に使わず担当者へ",
    stopped: true,
    messages: [
      app("m3-1", "2026-12-10T10:18", "面談は受けたいのですが、持病の通院があり平日の昼は難しいかもしれません。"),
    ],
  },
  {
    id: "a4",
    name: "伊藤 健",
    media: "A",
    job: "施工管理（住宅）",
    receivedAt: "2026-12-07T21:50",
    status: "waiting",
    category: "undecided",
    confidence: 0.93,
    reason: "「春ごろに考えたい」＝転職時期は未定",
    waitUntil: "2027-02-15",
    messages: [
      app("m4-1", "2026-12-07T21:50", "今すぐではなく、春ごろに考えたいと思っています。", "sms"),
      sys("m4-2", "2026-12-07T21:52", "（保留のご案内）", "T04", "sms"),
    ],
  },
  {
    id: "a5",
    name: "渡辺 さくら",
    media: "A",
    job: "人事・労務",
    receivedAt: "2026-12-10T11:05",
    status: "approval",
    category: "question",
    confidence: 0.91,
    reason: "「オンラインですか」「服装は」＝面談についての質問",
    candidates: [
      { date: "2026-12-11", hour: 12 },
      { date: "2026-12-12", hour: 18 },
      { date: "2026-12-14", hour: 19 },
    ],
    followStep: 0,
    contact: { email: "s.watanabe@example.jp", rdsId: "RDS-0505" },
    messages: [
      app("m5-0", "2026-12-10T11:05", "スカウトありがとうございます。少し興味があります。", "rds"),
      sys("m5-01", "2026-12-10T11:15", "（候補日時の提示）", "T01"),
      app("m5-1", "2026-12-10T13:58", "面談はオンラインですか？服装は自由でしょうか。", "rds"),
      {
        id: "m5-2",
        at: "2026-12-10T14:00",
        from: "system",
        channel: "rds",
        text: "渡辺 さくら様\nご質問ありがとうございます。\n面談はオンライン（Google Meet）またはお電話で行います。カメラはオフでも問題ございません。\n服装は自由です。普段着のままでご参加ください。\nよろしければ、先にお送りした候補日時から番号をお選びください。\n\nサンプル人材紹介 キャリア相談窓口",
        template: "Q",
        state: "pending",
      },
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
    confidence: 0.95,
    reason: "「火曜の夜なら」＝候補を再提示して確定",
    staff: "nakamura",
    bookingId: "b-yamada",
    messages: [app("m6-1", "2026-12-05T08:30", "火曜の夜なら大丈夫です。"), sys("m6-2", "2026-12-05T08:32", "（面談予約の確定）", "T02")],
  },
  {
    id: "a7",
    name: "中村 葵",
    media: "B",
    job: "販売スタッフ",
    receivedAt: "2026-12-09T09:12",
    status: "stopped",
    category: "decline",
    confidence: 0.97,
    reason: "「今回は見送ります」＝辞退",
    stopped: true,
    messages: [app("m7-1", "2026-12-09T09:12", "今回は見送ります。今後の連絡も不要です。", "sms"), sys("m7-2", "2026-12-09T09:14", "（辞退へのお礼）", "T05", "sms")],
  },
  {
    id: "a8",
    name: "小林 拓海",
    media: "A",
    job: "物流管理（倉庫）",
    receivedAt: "2026-11-28T18:20",
    status: "hired",
    category: "interview",
    confidence: 0.98,
    reason: "候補①を選択",
    staff: "yamamoto",
    bookingId: "b-kobayashi",
    messages: [app("m8-1", "2026-11-28T18:20", "①でお願いします。"), sys("m8-2", "2026-11-28T18:21", "（面談予約の確定）", "T02")],
  },
  {
    id: "a9",
    name: "加藤 真由",
    media: "A",
    job: "一般事務",
    receivedAt: "2026-12-09T23:47",
    status: "booked",
    category: "interview",
    confidence: 0.95,
    reason: "深夜の返信に自動で候補を提示 →「土曜19時」で確定",
    staff: "sasaki",
    bookingId: "b-kato",
    messages: [
      app("m9-1", "2026-12-09T23:47", "夜分にすみません、面談をお願いしたいです。"),
      sys("m9-2", "2026-12-09T23:49", "（候補日時の提示）", "T01"),
      app("m9-3", "2026-12-10T00:20", "土曜の19時でお願いします。"),
      sys("m9-4", "2026-12-10T00:21", "（面談予約の確定）", "T02"),
    ],
  },
  {
    id: "a10",
    name: "吉田 陸",
    media: "B",
    job: "ルート営業",
    receivedAt: "2026-12-10T11:30",
    status: "review",
    category: "complaint",
    confidence: 0.93,
    reason: "「何度も連絡が来て迷惑」＝苦情",
    stopped: true,
    messages: [app("m10-1", "2026-12-10T11:30", "何度も連絡が来て正直迷惑です。", "sms")],
  },
  {
    id: "a11",
    name: "佐藤 優花",
    media: "A",
    job: "受付・秘書",
    receivedAt: "2026-12-10T09:02",
    status: "proposed",
    category: "interview",
    confidence: 0.92,
    reason: "「詳しく聞きたい」＝面談の意向あり",
    candidates: [
      { date: "2026-12-11", hour: 19 },
      { date: "2026-12-12", hour: 18 },
      { date: "2026-12-14", hour: 13 },
    ],
    followStep: 0,
    followNext: "2026-12-11T09:12",
    contact: { email: "y.sato@example.jp", phone: "090-0000-1111", rdsId: "RDS-1111" },
    messages: [app("m11-1", "2026-12-10T09:02", "求人について詳しく聞きたいです。", "rds"), sys("m11-2", "2026-12-10T09:12", "（候補日時の提示）", "T01")],
  },
  {
    id: "a12",
    name: "松本 蓮",
    media: "A",
    job: "製造オペレーター",
    receivedAt: "2026-12-10T12:44",
    status: "review",
    category: "unknown",
    confidence: 0.45,
    reason: "意向を読み取れない短い返信。確信度が基準未満",
    messages: [app("m12-1", "2026-12-10T12:44", "よろしくです", "rds")],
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
  followHours: [24, 48, 72, 144],
  assign: "least",
  dailyLimit: 5,
};

/** 体験用の応募者の名前（順番に使う） */
export const TRIAL_NAMES = ["体験 太郎", "体験 花子", "体験 一郎", "体験 さくら", "体験 健太", "体験 葵"];

export const TRIAL_JOBS = ["カスタマーサポート", "営業事務", "経理アシスタント", "店舗スタッフ", "総務", "コールセンターSV"];

/** 「返信を試す」の例文 */
export const SAMPLE_REPLIES: { label: string; text: string; expect: Category | "conflict" | "sensitive" }[] = [
  { label: "番号で選ぶ", text: "②でお願いします", expect: "interview" },
  { label: "あいまいな日時", text: "来週の夜なら可能です", expect: "interview" },
  { label: "曜日と時刻を指定", text: "木曜の12時は空いていますか", expect: "interview" },
  { label: "面談についての質問", text: "面談はオンラインですか？服装は自由でしょうか。", expect: "question" },
  { label: "求人条件の質問", text: "この求人の年収はどのくらいですか？", expect: "question" },
  { label: "転職時期未定", text: "今すぐではなく、春ごろに考えたいです", expect: "undecided" },
  { label: "辞退・停止希望", text: "今回は見送ります。今後の連絡は不要です。", expect: "decline" },
  { label: "苦情", text: "何度も連絡が来て正直迷惑です", expect: "complaint" },
  { label: "健康に関する記載", text: "持病の通院があるので、平日の昼は難しいかもしれません", expect: "sensitive" },
  { label: "意向が読み取れない", text: "よろしくです", expect: "unknown" },
];

export function nextDays(from: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(from, i));
}
