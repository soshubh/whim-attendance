import type { ReactNode } from "react";

import { Appearance } from "../appearance";
import "./admin.css";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Appearance />
      {children}
    </>
  );
}
