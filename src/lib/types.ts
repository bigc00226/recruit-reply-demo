/** 返信の6分類（ご提示資料「04｜返信の仕分け」と同じ）。AIが読むのはメール・SMSで届いた返信 */
export type Category = "interview" | "question" | "undecided" | "decline" | "complaint" | "unknown";

/** 分類ごとの扱い：自動送信／担当者が承認してから送信／担当者に回す（自動送信しない） */
export type RuleAction = "auto" | "approve" | "human";

/**
 * 連絡の経路：RDS（リクルートダイレクトスカウトのメッセージ）・メール・SMS・予約ページ。
 * RDSは本文を自動で取り込まず、新着通知メールだけを受け取る。
 */
export type Channel = "rds" | "mail" | "sms" | "web";

/** 求職者が予約ページで選ぶ、ご希望の連絡方法 */
export type ContactChannel = "mail" | "sms";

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
  state?: "sent" | "pending" | "scheduled" | "held"; // 送信済み／承認待ち（RDSは担当者の送信待ち）／送信予約／送信保留
  scheduledFor?: string;
  /** RDSの中にあるメッセージ（システムには新着通知だけが届き、本文は担当者がRDSで確認する） */
  inRds?: boolean;
  /** RDSの新着を担当者が確認するまで、一時的に保留している送信 */
  heldBy?: "rds";
};

export type ApplicantStatus =
  | "rds" // RDSの新着あり：担当者の確認・定型文の送信待ち
  | "invited" // 予約ページを案内済み（求職者の予約待ち。追客はしない）
  | "proposed" // メール・SMSで候補日時を提示済み（返信待ち）
  | "booked" // 面談予約済み
  | "done" // 面談実施
  | "hired" // 決定
  | "waiting" // 保留（転職時期が未定）
  | "stopped" // 送信停止（辞退・停止希望）
  | "review" // 担当者の確認待ち
  | "approval"; // 送信前の承認待ち

export type Applicant = {
  id: string;
  name: string;
  media: "A" | "B"; // A = RDS、B = 自社LP（媒体を追加した場合の例）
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
  /** RDSでスカウトを送った担当者（初回面談はこの担当者が原則） */
  scoutBy?: StaffId;
  stopped?: boolean; // 自動対応を止めている
  /** 同一人物の特定に使う連絡先（どの経路から連絡が来ても、この1人の履歴にまとめる） */
  contact?: { email?: string; phone?: string; rdsId?: string };
  /** 予約ページで選んだ、ご希望の連絡方法 */
  prefer?: ContactChannel;
  /** RDSの新着を担当者が確認したあとに戻す状態 */
  resumeStatus?: ApplicantStatus;
  messages: Message[];
  isTrial?: boolean; // 「返信を試す」で作った体験用の応募者
};

export type LogKind = "classify" | "send" | "book" | "hold" | "human" | "stop" | "notify" | "page" | "remind" | "correct" | "approve" | "error";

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
  remindHour: number; // 前日のご案内を送る時刻
  remindChannel: "prefer" | ContactChannel; // 前日のご案内の経路（求職者の希望に合わせる／メール／SMS）
  notifyTo: "phone" | "teams" | "mail"; // RDSの新着を知らせる先
  scoutSenderFirst: boolean; // RDS経由の方の初回面談は、スカウトの送信者を優先して割り当てる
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
