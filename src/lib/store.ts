"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_CLOCK, DEFAULT_SETTINGS, INITIAL_SEQ, SEED_APPLICANTS, SEED_BOOKINGS } from "./data";
import type { DemoState } from "./types";

const STORAGE_KEY = "recruit-reply-demo:v2";
const VERSION = 2;

export const INITIAL_STATE: DemoState = {
  version: VERSION,
  clock: DEFAULT_CLOCK,
  applicants: SEED_APPLICANTS,
  bookings: SEED_BOOKINGS,
  extraBusy: [],
  log: [
    { id: "l1", at: "2026-12-10T09:12", kind: "send", applicantId: "a11", text: "佐藤 優花さん：担当者が取り込んだRDSの返信に、メールで候補日時を3つ提示（T01）" },
    { id: "l2", at: "2026-12-10T10:18", kind: "human", applicantId: "a3", text: "高橋 結衣さん：健康に関する記載ありのため自動送信を止めて担当者に通知" },
    { id: "l3", at: "2026-12-10T11:30", kind: "human", applicantId: "a10", text: "吉田 陸さん：苦情・個別相談のため自動送信を止めて担当者に通知" },
    { id: "l4", at: "2026-12-10T12:44", kind: "human", applicantId: "a12", text: "松本 蓮さん：判断不能のため自動送信を止めて担当者に通知" },
    { id: "l5", at: "2026-12-10T14:00", kind: "approve", applicantId: "a5", text: "渡辺 さくらさん：質問への回答案を作成（承認待ち）" },
    { id: "l0", at: "2026-12-08T17:15", kind: "error", applicantId: "a2", text: "鈴木 翔太さん：SMSが番号に届かなかったため、メールで送り直し。電話番号の確認を担当者に依頼" },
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
