"use client";

import { type ReactNode, useSyncExternalStore } from "react";

const subscribe = () => () => {};
export function AuthClientOnly({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return mounted ? <>{children}</> : null;
}
