import type { ComponentProps } from "react";
import styles from "./dropdown.module.css";

export function Dropdown(props: Omit<ComponentProps<"select">, "multiple" | "size">) {
  return (
    <span className={styles.field}>
      <select {...props} />
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
        <path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
