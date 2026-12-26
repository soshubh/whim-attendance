"use client";

import { useEffect } from "react";


const DEACTIVATED_REDIRECT =
  "/get-access?message=Your%20account%20has%20been%20disabled%20from%20admin%20side.";

export function AccountStatusGuard() {

  useEffect(() => {
    let cancelled = false;

    async function checkAccountStatus() {
      if (location.pathname === "/get-access") return;
      const response = await fetch("/api/get-access/state", {
        method: "GET",
        cache: "no-store",
      });

      if (cancelled || ![401, 403].includes(response.status)) {
        return;
      }

      if (response.status === 401) { location.replace("/get-access"); return; }
      await fetch("/logout");

      if (!cancelled) {
        window.location.href = DEACTIVATED_REDIRECT;
      }
    }

    void checkAccountStatus();

    const intervalId = window.setInterval(() => {
      void checkAccountStatus();
    }, 30_000);

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void checkAccountStatus();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return null;
}
