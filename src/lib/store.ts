"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_CLOCK, DEFAULT_SETTINGS, INITIAL_SEQ, SEED_APPLICANTS, SEED_BOOKINGS } from "./data";
import type { DemoState } from "./types";

const STORAGE_KEY = "recruit-reply-demo:v3";
const VERSION = 3;

export const INITIAL_STATE: DemoState = {
  version: VERSION,
  clock: DEFAULT_CLOCK,
  applicants: SEED_APPLICANTS,
  bookings: SEED_BOOKINGS,
  extraBusy: [],
  log: [
    { id: "l1", at: "2026-12-09T20:31", kind: "book", applicantId: "a13", text: "井上 七海さん：予約ページから12月10日(木) 17:00で予約（担当 中村・担当者の操作なし）" },
    { id: "l2", at: "2026-12-09T22:31", kind: "book", applicantId: "a1", text: "田中 美咲さん：予約ページから12月11日(金) 18:00で予約（担当 山本・担当者の操作なし）" },
    { id: "l3", at: "2026-12-09T23:47", kind: "book", applicantId: "a9", text: "加藤 真由さん：深夜に予約ページから12月12日(土) 19:00で予約（担当 佐々木・担当者の操作なし）" },
    { id: "l4", at: "2026-12-09T23:48", kind: "error", applicantId: "a9", text: "加藤 真由さん：予約確定のSMSが番号に届かなかったため、メールで送り直し。電話番号の確認を担当者に依頼" },
    { id: "l5", at: "2026-12-10T10:18", kind: "human", applicantId: "a3", text: "高橋 結衣さん：健康に関する記載ありのため自動送信を止めて担当者に通知" },
    { id: "l6", at: "2026-12-10T11:30", kind: "human", applicantId: "a10", text: "吉田 陸さん：苦情・個別相談のため自動送信を止めて担当者に通知" },
    { id: "l7", at: "2026-12-10T12:44", kind: "human", applicantId: "a12", text: "松本 蓮さん：判断不能のため自動送信を止めて担当者に通知" },
    { id: "l8", at: "2026-12-10T14:00", kind: "approve", applicantId: "a5", text: "渡辺 さくらさん：質問への回答案を作成（承認待ち）" },
    { id: "l9", at: "2026-12-10T14:05", kind: "notify", applicantId: "a11", text: "佐藤 優花さん：RDSの新着通知を受信 → 担当者のスマホ（SMS）に通知し、予約ページの定型文を用意" },
  ],
  corrections: [],
  settings: DEFAULT_SETTINGS,
  seq: INITIAL_SEQ,
};

let current: DemoState | null = null;
const listeners = new Set<() => void>();

function load(): DemoState {
  if (current) return current;
  current = INITIAL_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed.version === VERSION) current = { ...INITIAL_STATE, ...parsed, settings: { ...DEFAULT_SETTINGS, ...parsed.settings } };
    }
  } catch {
    current = INITIAL_STATE;
  }
  return current;
}

function emit() {
  for (const l of listeners) l();
}

export function getState(): DemoState {
  return load();
}

/** 新しい状態を保存して画面に反映する */
export function commit(next: DemoState) {
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* 保存できなくてもデモは動く */
  }
  emit();
}

export function update(fn: (s: DemoState) => DemoState) {
  commit(fn(load()));
}

export function resetDemo() {
  commit(INITIAL_STATE);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      current = null;
      emit();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const getServerSnapshot = () => INITIAL_STATE;

export function useDemoState(): DemoState {
  return useSyncExternalStore(subscribe, load, getServerSnapshot);
}

const noopSubscribe = () => () => {};
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
