import { GridBackground } from "@/app/components/grid-background";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { MarketingFooter } from "./marketing-footer";
import { Navigation } from "./navigation";

type MarketingPageShellProps = {
  children: ReactNode;
  className?: string;
};

export function MarketingPageShell({
  children,
  className,
}: MarketingPageShellProps) {
  return (
    <div className="marketing-surface">
      <GridBackground />
      <div className="marketing-shell">
        <main className={cn("marketing-page", className)}>
          <Navigation />
          {children}
          <MarketingFooter />
        </main>
      </div>
    </div>
  );
}
