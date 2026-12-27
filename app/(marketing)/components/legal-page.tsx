import styles from "../playground.module.css";
import type { ReactNode } from "react";

import { Playground } from "../playground";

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
    <Playground access>
      <main className={styles.legal} aria-label={eyebrow}>
        <div>
          <header>
            <h1>{title}</h1>
            <p>{intro}</p>
            <small>{lastUpdated}</small>
          </header>
        </div>
        <div>
          {sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              {section.body.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </section>
          ))}
        </div>
      </main>
    </Playground>
  );
}
