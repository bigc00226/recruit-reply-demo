"use client";

import { useSyncExternalStore } from "react";

function subscribeHash(cb: () => void) {
  window.addEventListener("hashchange", cb);
  window.addEventListener("popstate", cb);
  const t = window.setTimeout(cb, 0);
  return () => {
    window.removeEventListener("hashchange", cb);
    window.removeEventListener("popstate", cb);
    window.clearTimeout(t);
  };
}

const getHash = () => decodeURIComponent(window.location.hash.slice(1));
const getServerHash = () => "";

export function useHash(): string {
  return useSyncExternalStore(subscribeHash, getHash, getServerHash);
}

export function setHash(id: string) {
  window.history.replaceState(window.history.state, "", id ? `#${id}` : window.location.pathname);
  window.dispatchEvent(new Event("hashchange"));
}
