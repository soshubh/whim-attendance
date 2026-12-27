import styles from "../home.module.css";
import type { ReactNode } from "react";

import { MarketingPageShell } from "./marketing-page-shell";

type LegalSection = {
  title: string;
  body: ReactNode[];
};

type LegalPageProps = {
  eyebrow: string;
  title: string;
  intro: string;
  lastUpdated: string;
  sections: LegalSection[];
};

export function LegalPage({
  eyebrow,
  title,
  intro,
  lastUpdated,
  sections,
}: LegalPageProps) {
  return (
    <MarketingPageShell>
      <article className={styles.legal} aria-label={eyebrow}>
        <h1>{title}</h1>
        <p>{intro}</p>
        <small>{lastUpdated}</small>
        {sections.map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            {section.body.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </section>
        ))}
      </article>
    </MarketingPageShell>
  );
}
