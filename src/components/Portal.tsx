"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/** モーダルを body 直下に出す（親要素の transform などの影響を受けないように） */
export function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}
