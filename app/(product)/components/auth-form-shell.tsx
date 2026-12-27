import type { ReactNode } from "react";
import s from "../../(marketing)/playground.module.css";

export function AuthFormShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className={s.auth} aria-labelledby="access-title">
      <div aria-live="polite">
        <h1 id="access-title">{title}</h1>
        <p>{description}</p>
      </div>
      <div>{children}</div>
    </section>
  );
}
