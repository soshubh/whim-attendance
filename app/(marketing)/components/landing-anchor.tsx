"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

type LandingAnchorProps = Omit<ComponentProps<"a">, "href"> & {
  href: `#${string}`;
};

export function LandingAnchor({ href, ...props }: LandingAnchorProps) {
  return (
    <Link
      {...props}
      href={href}
      onNavigate={(event) => {
        const target = document.getElementById(href.slice(1));
        if (!target) return;
        event.preventDefault();
        // Next's cached route may already include a hash. Its patched pushState
        // keeps router history intact and resolves this fragment against the current URL.
        if (window.location.hash !== href) {
          window.history.pushState(null, "", href);
        }
        // Start subsequent Tab navigation here without undoing the header offset.
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start", behavior: "instant" });
      }}
    />
  );
}
