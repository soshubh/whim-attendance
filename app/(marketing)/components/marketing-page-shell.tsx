import type { ReactNode } from "react";
import styles from "../home.module.css";
import { MarketingFooter } from "./marketing-footer";
import { Navigation } from "./navigation";

export function MarketingPageShell({ children }: { children: ReactNode }) {
  return (
    <div data-whim-landing="" className={styles.top}>
      <div className={styles.home}>
        <Navigation />
        <main>{children}</main>
        <MarketingFooter />
      </div>
    </div>
  );
}
