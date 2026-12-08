/** 返信の6分類（ご提示資料「04｜返信の仕分け」と同じ） */
export type Category = "interview" | "question" | "undecided" | "decline" | "complaint" | "unknown";

/** 分類ごとの扱い：自動送信／担当者が承認してから送信／担当者に回す（自動送信しない） */
export type RuleAction = "auto" | "approve" | "human";

/** 連絡の経路：RDS（リクルートダイレクトスカウトのメッセージ）・メール・SMS */
export type Channel = "rds" | "mail" | "sms";

export type StaffId = "yamamoto" | "sasaki" | "nakamura";

export type Slot = { date: string; hour: number }; // date: YYYY-MM-DD, hour: 開始時刻（1枠60分）

export type Booking = {
  id: string;
  applicantId: string;
  staff: StaffId;
  slot: Slot;
  url: string;
  status: "hold" | "booked" | "done" | "canceled" | "noshow"; // hold = 承認待ちの間の仮押さえ
};

export type MessageFrom = "system" | "applicant" | "staff";

export type Message = {
  id: string;
  at: string; // デモ内の時刻（ISO）
  from: MessageFrom;
  channel: Channel;
  text: string;
  template?: string; // 使った定型文の番号
  state?: "sent" | "pending" | "scheduled" | "held"; // 送信済み／承認待ち／送信予約／送信保留
  scheduledFor?: string;
};

export type ApplicantStatus =
  | "new" // 未対応
  | "proposed" // 候補日時を提示済み（返信待ち）
  | "booked" // 面談予約済み
  | "done" // 面談実施
  | "hired" // 決定
  | "waiting" // 時期待ち（転職時期未定）
  | "stopped" // 追客停止（辞退・停止希望）
  | "review" // 担当者の確認待ち
  | "approval"; // 送信前の承認待ち

export type Applicant = {
  id: string;
  name: string;
  media: "A" | "B";
  job: string;
  receivedAt: string;
  status: ApplicantStatus;
  category?: Category;
  confidence?: number;
  reason?: string;
  sensitive?: boolean;
  candidates?: Slot[];
  bookingId?: string;
  staff?: StaffId;
  stopped?: boolean; // 自動対応を止めている
  followStep?: number; // 何回目の追客まで進んだか（0 = 初回のみ）
  followNext?: string; // 次の追客の予定時刻
  waitUntil?: string; // 時期待ちリスト：担当者に知らせる時期
  /** 同一人物の特定に使う連絡先（どの経路から返信が来ても、この1人の履歴にまとめる） */
  contact?: { email?: string; phone?: string; rdsId?: string };
  messages: Message[];
  isTrial?: boolean; // 「返信を試す」で作った体験用の応募者
};

export type LogKind = "classify" | "send" | "book" | "hold" | "human" | "stop" | "followup" | "remind" | "correct" | "approve" | "error";

export type LogEntry = {
  id: string;
  at: string;
  kind: LogKind;
  applicantId?: string;
  text: string;
};

export type Correction = {
  at: string;
  applicantId: string;
  before: Category;
  after: Category;
  text: string;
};

export type Settings = {
  mode: "trial" | "live"; // 試作：すべて承認してから送信／本番：分類ごとのルールどおり
  rules: Record<Category, RuleAction>;
  threshold: number; // これ未満の確信度は担当者へ
  smsQuietStart: number;
  smsQuietEnd: number;
  mailQuiet: boolean;
  mailQuietStart: number;
  mailQuietEnd: number;
  followHours: number[]; // 追客の間隔（初回からの経過時間）
  assign: "least" | "order";
  dailyLimit: number; // 1人あたり1日に送る上限
};

export type DemoState = {
  version: number;
  clock: string; // デモ内の「いま」
  applicants: Applicant[];
  bookings: Booking[];
  extraBusy: string[]; // 同時予約の競合などで埋まった枠（"YYYY-MM-DD|hour"）
  log: LogEntry[];
  corrections: Correction[];
  settings: Settings;
  seq: number;
};
