"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";


type DashboardLiveRefreshProps = {
  userId: string;
};

export function DashboardLiveRefresh({ userId }: DashboardLiveRefreshProps) {
  const router = useRouter();

  useEffect(() => {

    function refreshDashboard() {
      startTransition(() => {
        router.refresh();
      });
    }

    const timer = window.setInterval(() => {
      if (!document.hidden) refreshDashboard();
    }, 30000);

    return () => {
      window.clearInterval(timer);
    };
  }, [router, userId]);

  return null;
}
