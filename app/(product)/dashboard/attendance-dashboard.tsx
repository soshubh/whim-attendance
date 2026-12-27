"use client";

import { PhoneMonth, PhoneTabs, type Tab } from "./components/phone";
import { Dropdown } from "@/app/components/dropdown";
import { APP_TIMEZONE, attendanceDateKey, attendanceInstant } from "@/lib/attendance-time";
import { sampleAttendance } from "./sample-attendance";
import { averageDay, durationLabel, workday } from "./workday";
import { WorkdaySummary } from "./components/workday-summary";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RecordDialog } from "./components/record-dialog";

import type { AttendanceSettingsPayload } from "@/lib/attendance-settings";
import type {
  AddRecordInput,
  CalendarBadge,
  CalendarCell,
  DashboardAttendanceLog,
  DashboardListEntry,
  DashboardPanelType,
  DashboardStatSummary,
  SelectedDateDetail,
} from "./dashboard-shared";
import { AttendanceAgenda, ViewControls, type CalendarRange } from "./components/attendance-views";
import { YearCalendar } from "./components/year-calendar";
import { DashboardLeftPanel } from "./components/dashboard-left-panel";
import { DashboardMiddlePanel } from "./components/dashboard-middle-panel";
import { DashboardRightPanel } from "./components/dashboard-right-panel";
import { DashboardTopPanel } from "./components/dashboard-top-panel";

export type { DashboardAttendanceLog } from "./dashboard-shared";

type QuickActionType = "leave" | "wfh";
type LeaveCategory =
  | "Earned Leave"
  | "Casual Leave"
  | "Sick Leave"
  | "Compensatory Off"
  | "Public Holidays"
  | "Restricted Holidays"
  | "Loss of Pay (LOP)";

type RecurringLeaveRule = {
  weekday: number;
  weeks: Array<1 | 2 | 3 | 4 | 5>;
};

type AttendanceDashboardProps = {
  initialLogs: DashboardAttendanceLog[];
  initialMonthCache?: Record<string, DashboardAttendanceLog[]>;
  initialMonthKey: string;
  todayKey: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  initialSettings: AttendanceSettingsPayload;
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const RIGHT_PANEL_TRANSITION_MS = 280;
const RIGHT_PANEL_ENTER_DELAY_MS = 24;
const LEAVE_CATEGORIES: LeaveCategory[] = [
  "Earned Leave",
  "Casual Leave",
  "Sick Leave",
  "Compensatory Off",
  "Public Holidays",
  "Restricted Holidays",
  "Loss of Pay (LOP)",
];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function getDateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getDateFromDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getDisplayDate(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day, 12));
}

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function getMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: APP_TIMEZONE,
  }).format(getDisplayDate(year, month, 1));
}

function getNextMonthKey(monthKey: string, delta: number) {
  const [year, month] = monthKey.split("-").map(Number);
  const next = new Date(year, month - 1 + delta, 1);
  return getMonthKey(next);
}

function getShortDateLabel(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: APP_TIMEZONE,
  }).format(getDisplayDate(year, month, day));
}

function getLongDateLabel(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: APP_TIMEZONE,
  }).format(getDisplayDate(year, month, day));
}

function getTimeLabel(timestamp: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: APP_TIMEZONE,
  })
    .format(attendanceInstant(timestamp))
    .replace(/\s/g, "");
}

function getFirstName(fullName: string | null, email: string | null) {
  const trimmedName = fullName?.trim();

  if (trimmedName) {
    return trimmedName.split(/\s+/)[0] ?? trimmedName;
  }

  if (email) {
    return email.split("@")[0] ?? "User";
  }

  return "User";
}

function getUserInitial(fullName: string | null, email: string | null) {
  const firstName = getFirstName(fullName, email).trim();
  return firstName.charAt(0).toUpperCase() || "U";
}

function isWeeklyOffLog(log: DashboardAttendanceLog) {
  return log.event_type === "LEAVE" && log.leave_category === "Weekly Off";
}

function isAutoWeeklyOffLog(log: DashboardAttendanceLog) {
  return (
    isWeeklyOffLog(log) &&
    (!log.event_label || log.event_label.startsWith("AUTO_WEEKLY_OFF:"))
  );
}

function getWeekdayOccurrenceInMonth(date: Date) {
  return Math.floor((date.getDate() - 1) / 7) + 1;
}

function doesRecurringRuleMatchDate(dateKey: string, rule: RecurringLeaveRule) {
  const date = getDateFromDateKey(dateKey);

  if (date.getDay() !== rule.weekday) {
    return false;
  }

  const weekdayOccurrence = getWeekdayOccurrenceInMonth(date);
  return rule.weeks.includes(weekdayOccurrence as RecurringLeaveRule["weeks"][number]);
}

function getPresentEntry(log: DashboardAttendanceLog) {
  if (log.event_type === "IN") {
    return {
      tone: "present-in" as const,
      title: "Check-in",
      meta: getTimeLabel(log.event_time),
    };
  }

  return {
    tone: "present-out" as const,
    title: "Check-out",
    meta: getTimeLabel(log.event_time),
  };
}

function getSelectedDateEntry(log: DashboardAttendanceLog) {
  if (log.event_type === "IN" || log.event_type === "OUT") {
    return getPresentEntry(log);
  }

  if (log.event_type === "WFH") {
    return {
      tone: "wfh" as const,
      title: "WFH",
      meta: "Work from home recorded",
    };
  }

  if (isWeeklyOffLog(log)) {
    return {
      tone: "weekoff" as const,
      title: "Leave",
      meta: log.event_label && !log.event_label.startsWith("AUTO_") ? log.event_label : "Weekly Off",
    };
  }

  const cleanLeaveLabel =
    log.event_label && !log.event_label.startsWith("AUTO_") ? log.event_label : null;
  const leaveMeta = [log.leave_category, cleanLeaveLabel].filter(Boolean).join(" · ");

  return {
    tone: "leave" as const,
    title: "Leave",
    meta: leaveMeta || "Leave recorded",
  };
}

function groupLogs(logs: DashboardAttendanceLog[]) {
  const grouped = new Map<string, DashboardAttendanceLog[]>();

  for (const log of logs) {
    const dateKey = attendanceDateKey(log.event_time);
    const current = grouped.get(dateKey) ?? [];
    current.push(log);
    grouped.set(dateKey, current);
  }

  // Keep the calendar preview and activity drawer in the same order.
  function priority(log: DashboardAttendanceLog) {
    if (log.event_type === "IN" || log.event_type === "OUT") return 0;
    return isWeeklyOffLog(log) ? 2 : 1;
  }

  for (const dateLogs of grouped.values()) {
    dateLogs.sort((left, right) =>
      priority(left) - priority(right) ||
      attendanceInstant(right.event_time).getTime() - attendanceInstant(left.event_time).getTime()
    );
  }

  return grouped;
}

export function AttendanceDashboard({
  initialLogs,
  initialMonthCache = {},
  initialMonthKey,
  todayKey,
  userId,
  fullName,
  email,
  initialSettings,
}: AttendanceDashboardProps) {
  const firstName = getFirstName(fullName, email);
  const userInitial = getUserInitial(fullName, email);
  const identityName = fullName ?? firstName;
  const [phone,setPhone] = useState(false);
  const [tab,setTab] = useState<Tab>("Today");
  const [desktop, setDesktop] = useState(false);
  const [now, setNow] = useState(0);
  const [localDateTime, setLocalDateTime] = useState("");
  const [monthKey, setMonthKey] = useState(initialMonthKey);
  const [range, setRange] = useState<CalendarRange>("Month");
  const [activity, setActivity] = useState(false);
  const [anchor, setAnchor] = useState(todayKey);
  const focusDate = anchor.startsWith(monthKey) ? anchor : monthKey + "-01";
  const weekStart = getDateFromDateKey(focusDate);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const first = getDateKey(weekStart);
  const last = getDateKey(weekEnd);
  const neighbor = range === "Week"
    ? [first, last].find(key => !key.startsWith(monthKey))?.slice(0, 7)
    : undefined;
  const [extra, setExtra] = useState<{ month: string; rows: DashboardAttendanceLog[] | null }>();
  const [todayMonthLogs, setTodayMonthLogs] = useState(initialLogs);
  const [liveLogs, setLogs] = useState(initialLogs);
  const [samples, setSamples] = useState<DashboardAttendanceLog[] | null>(null);
  const sampleId = useRef(-1000);
  const logs = useMemo(() => samples?.filter(row => row.event_time.startsWith(monthKey)) ?? liveLogs,
    [samples, monthKey, liveLogs]);

  useEffect(() => {
    if (process.env.NODE_ENV === "development" &&
        ["localhost", "127.0.0.1"].includes(window.location.hostname) &&
        new URLSearchParams(window.location.search).get("preview") !== "live") {
      setSamples(sampleAttendance(key =>
        initialSettings.recurringRules.some(rule => doesRecurringRuleMatchDate(key, rule)), todayKey));
    }
  }, [todayKey, initialSettings]);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [activePanel, setActivePanel] = useState<DashboardPanelType | null>(null);
  const [renderedPanel, setRenderedPanel] = useState<DashboardPanelType | null>(null);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(false);
  const [quickAction, setQuickAction] = useState<QuickActionType | null>(null);
  const [quickDate, setQuickDate] = useState("");
  const [quickLeaveCategory, setQuickLeaveCategory] = useState<LeaveCategory>("Casual Leave");
  const [quickLeaveNote, setQuickLeaveNote] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [deletingEntryId, setDeletingEntryId] = useState<number | null>(null);
  const [deleteEntryError, setDeleteEntryError] = useState("");
  const [settingsState, setSettingsState] = useState(initialSettings);
  const [hasHydrated, setHasHydrated] = useState(false);
  const monthCacheRef = useRef(new Map<string, DashboardAttendanceLog[]>(Object.entries(initialMonthCache)));
  const refreshTimeoutRef = useRef<number | null>(null);

  const fetchMonthLogs = useCallback(async (targetMonth: string) => {
    const response = await fetch(`/api/attendance?month=${targetMonth}`, {
      method: "GET",
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => ({}))) as {
      logs?: DashboardAttendanceLog[];
    };

    if (!response.ok) {
      return null;
    }

    const nextLogs = payload.logs ?? [];
    monthCacheRef.current.set(targetMonth, nextLogs);
    if (targetMonth === initialMonthKey) setTodayMonthLogs(nextLogs);
    return nextLogs;
  }, [initialMonthKey]);

  function openMonth(targetMonthKey: string, nextSelectedDateKey: string | null = null) {
    if (targetMonthKey === monthKey && nextSelectedDateKey === selectedDateKey) {
      return;
    }

    setSelectedDateKey(nextSelectedDateKey);
    const cachedLogs = monthCacheRef.current.get(targetMonthKey);

    if (cachedLogs) {
      setLogs(cachedLogs);
      setLoadingMonth(false);
    } else {
      setLoadingMonth(true);
      setLogs([]);
    }

    setMonthKey(targetMonthKey);
  }

  useEffect(() => {
    if (!neighbor) return;
    let active = true;
    const cached = monthCacheRef.current.get(neighbor);
    if (cached) setExtra({ month: neighbor, rows: cached });
    else void fetchMonthLogs(neighbor).catch(() => null).then(rows => {
      if (active) setExtra({ month: neighbor, rows });
    });
    return () => { active = false; };
  }, [neighbor, monthKey, fetchMonthLogs]);

  function movePeriod(delta: number) {
    const date = getDateFromDateKey(focusDate);
    if (range === "Year") {
      const month = date.getMonth();
      date.setFullYear(date.getFullYear() + delta);
      if (date.getMonth() !== month) date.setDate(0);
    } else if (range === "Month") {
      date.setDate(1);
      date.setMonth(date.getMonth() + delta);
    } else {
      date.setDate(date.getDate() + delta * (range === "Week" ? 7 : 1));
    }
    const key = getDateKey(date);
    setAnchor(key);
    setActivePanel(null);
    openMonth(key.slice(0, 7));
  }

  function handleDateCellClick(dateKey: string, inCurrentMonth: boolean) {
    setAnchor(dateKey);
    if (inCurrentMonth) {
      const isSameDate = !pinned && activePanel === "activity" && selectedDateKey === dateKey;
      setSelectedDateKey(isSameDate ? null : dateKey);
      setActivePanel(isSameDate ? null : "activity");
      return;
    }

    setActivePanel("activity");
    openMonth(dateKey.slice(0, 7), dateKey);
  }

  useEffect(() => {
    monthCacheRef.current = new Map<string, DashboardAttendanceLog[]>(Object.entries(initialMonthCache));
    monthCacheRef.current.set(initialMonthKey, initialLogs);
    setTodayMonthLogs(initialLogs);

  }, [initialLogs, initialMonthCache, initialMonthKey]);

  useEffect(() => {
    const cachedLogs = monthCacheRef.current.get(monthKey);
    if (cachedLogs) {
      setLogs(cachedLogs);
      setLoadingMonth(false);
      setSelectedDateKey((current) => (current?.startsWith(monthKey) ? current : null));
      return;
    }

    let active = true;

    async function loadMonth(targetMonth: string) {
      setLoadingMonth(true);

      try {
        const nextLogs = await fetchMonthLogs(targetMonth);

        if (!nextLogs || !active) {
          return;
        }

        setLogs(nextLogs);
        setSelectedDateKey((current) => (current?.startsWith(targetMonth) ? current : null));
      } finally {
        if (active) {
          setLoadingMonth(false);
        }
      }
    }

    void loadMonth(monthKey);

    return () => {
      active = false;
    };
  }, [initialLogs, initialMonthCache, initialMonthKey, monthKey, todayKey, fetchMonthLogs]);

  useEffect(() => {
    const previousMonthKey = getNextMonthKey(monthKey, -1);
    const nextMonthKey = getNextMonthKey(monthKey, 1);

    if (neighbor !== previousMonthKey && !monthCacheRef.current.has(previousMonthKey)) {
      void fetchMonthLogs(previousMonthKey);
    }

    if (neighbor !== nextMonthKey && !monthCacheRef.current.has(nextMonthKey)) {
      void fetchMonthLogs(nextMonthKey);
    }
  }, [monthKey, neighbor, fetchMonthLogs]);

  useEffect(() => {
    setHasHydrated(true);
    const media = window.matchMedia("(min-width: 1101px)");
    const small = window.matchMedia("(max-width: 720px)");
    const sync = () => { setDesktop(media.matches); setPhone(small.matches); };
    small.addEventListener("change", sync);
    sync();
    media.addEventListener("change", sync);
    return () => { media.removeEventListener("change", sync); small.removeEventListener("change", sync); };
  }, []);

  useEffect(() => {
    function updateLocalClock() {
      setNow(Math.floor(Date.now() / 60000) * 60000);
      setLocalDateTime(
        new Intl.DateTimeFormat("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
        }).format(new Date()),
      );
    }

    updateLocalClock();
    const intervalId = window.setInterval(updateLocalClock, 1_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog[open], .app-dashboard-modal-backdrop")) {
        setActivePanel(null);
      }
    }

    if (!activePanel) {
      return undefined;
    }

    function dismissOutsidePanel(event: PointerEvent) {
      if (!(event.target instanceof Element)) return;
      if (document.querySelector("dialog[open], .app-dashboard-modal-backdrop")) return;
      if (event.target.closest(
        ".app-attendance-right-panel, .attendance-agenda-day, .app-attendance-date-cell, .app-dashboard-settings-trigger",
      )) return;
      setActivePanel(null);
      setSelectedDateKey(null);
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", dismissOutsidePanel);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", dismissOutsidePanel);
    };
  }, [activePanel]);

  useEffect(() => {
    if (activePanel) {
      setRenderedPanel(activePanel);
      if (window.matchMedia("(min-width: 721px) and (max-width: 1100px)").matches) {
        document.querySelector(".app-attendance-main-stage")?.scrollIntoView({ block: "nearest" });
      }
      const timeoutId = window.setTimeout(() => {
        setIsRightPanelOpen(true);
      }, RIGHT_PANEL_ENTER_DELAY_MS);

      return () => {
        window.clearTimeout(timeoutId);
      };
    }

    setIsRightPanelOpen(false);

    const timeoutId = window.setTimeout(() => {
      setRenderedPanel(null);
    }, RIGHT_PANEL_TRANSITION_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [activePanel]);

  function togglePanel(panel: DashboardPanelType) {
    setActivePanel((current) => (current === panel ? null : panel));
  }

  function handleSettingsSaved(nextSettings: AttendanceSettingsPayload) {
    setSettingsState(nextSettings);

    startTransition(async () => {
      monthCacheRef.current.clear();

      const nextLogs = await fetchMonthLogs(monthKey);

      if (!nextLogs) {
        return;
      }

      setLogs(nextLogs);
      setSelectedDateKey((current) => (current?.startsWith(monthKey) ? current : null));

      const previousMonthKey = getNextMonthKey(monthKey, -1);
      const nextMonthKey = getNextMonthKey(monthKey, 1);

      void fetchMonthLogs(previousMonthKey);
      void fetchMonthLogs(nextMonthKey);
    });
  }

  async function refreshSettingsState() {
    const response = await fetch("/api/settings/attendance", {
      method: "GET",
      cache: "no-store",
    });

    if (!response.ok) {
      return;
    }

    const payload = (await response.json().catch(() => null)) as AttendanceSettingsPayload | null;
    if (payload) {
      setSettingsState(payload);
    }
  }

  async function handleDeleteEntry(entryId: number) {
    if (samples) {
      setSamples(rows => rows?.filter(row => row.id !== entryId) ?? null);
      return true;
    }
    setDeletingEntryId(entryId);
    setDeleteEntryError("");

    try {
      const response = await fetch(`/api/attendance/${entryId}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };

      if (!response.ok) {
        setDeleteEntryError(payload.error ?? "Could not delete entry.");
        return false;
      }

      const nextLogs = logs.filter((log) => log.id !== entryId);
      setLogs(nextLogs);
      monthCacheRef.current.set(monthKey, nextLogs);
      if (monthKey === initialMonthKey) setTodayMonthLogs(nextLogs);
      await refreshSettingsState();
      return true;
    } finally {
      setDeletingEntryId(null);
    }
  }

  async function handleAddEntry(dateKey: string, payload: AddRecordInput) {
    const eventTime =
      payload.type === "IN" || payload.type === "OUT"
        ? `${dateKey}T${payload.time ?? "09:00"}:00`
        : `${dateKey}T00:00:00`;

    const eventType = payload.type === "WEEKLY_OFF" ? "LEAVE" : payload.type;
    const leaveCategory =
      payload.type === "LEAVE"
        ? payload.leaveCategory ?? "Casual Leave"
        : payload.type === "WEEKLY_OFF"
          ? "Weekly Off"
          : null;
    const eventLabel =
      payload.type === "WEEKLY_OFF"
        ? "Manual Weekly Off"
        : payload.type === "LEAVE" || payload.type === "IN" || payload.type === "OUT"
          ? payload.label?.trim() || null
          : null;

    if (samples) {
      const entry = { id: sampleId.current--, event_type: eventType, event_time: eventTime,
        leave_category: leaveCategory, event_label: eventLabel };
      setSamples(rows => rows && [...rows, entry]);
      return;
    }

    const response = await fetch("/api/attendance", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        eventType,
        eventTime,
        leaveCategory,
        eventLabel,
      }),
    });

    const result = (await response.json().catch(() => ({}))) as {
      error?: string;
      log?: DashboardAttendanceLog;
    };
    const saved = result.log;
    if (!response.ok || !saved) {
      throw new Error(result.error ?? "Could not confirm the saved record.");
    }

    const targetMonth = dateKey.slice(0, 7);
    const cached = monthCacheRef.current.get(targetMonth) ?? (targetMonth === initialMonthKey ? todayMonthLogs : undefined);
    if (cached) {
      const updated = [...cached.filter((log) => log.id !== saved.id), saved];
      monthCacheRef.current.set(targetMonth, updated);
      if (targetMonth === initialMonthKey) setTodayMonthLogs(updated);
      if (targetMonth === monthKey) setLogs(updated);
    } else if (targetMonth === monthKey) {
      setLogs((current) => [...current.filter((log) => log.id !== saved.id), saved]);
    }
  }

  function openQuickAction(action: QuickActionType) {
    setQuickAction(action);
    setQuickError("");
    setQuickSaving(false);
    setQuickDate(selectedDateKey ?? focusDate);
    setQuickLeaveCategory("Casual Leave");
    setQuickLeaveNote("");
  }

  async function saveQuickAction() {
    if (!quickAction || !quickDate) {
      setQuickError("Choose a date first.");
      return;
    }

    setQuickSaving(true);
    setQuickError("");

    try {
      await handleAddEntry(
        quickDate,
        quickAction === "leave"
          ? { type: "LEAVE", leaveCategory: quickLeaveCategory, label: quickLeaveNote }
          : { type: "WFH" },
      );
      setQuickAction(null);
    } catch (error) {
      setQuickError(error instanceof Error ? error.message : "Could not save record.");
    } finally {
      setQuickSaving(false);
    }
  }

  useEffect(() => {

    function refreshCurrentMonth() {
      startTransition(async () => {
        const nextLogs = await fetchMonthLogs(monthKey);

        if (!nextLogs) {
          return;
        }

        setLogs(nextLogs);
        setSelectedDateKey((current) =>
          current && current.startsWith(monthKey) ? current : null,
        );
      });
    }

    function scheduleRefreshCurrentMonth() {
      if (refreshTimeoutRef.current !== null) {
        window.clearTimeout(refreshTimeoutRef.current);
      }

      refreshTimeoutRef.current = window.setTimeout(() => {
        refreshTimeoutRef.current = null;
        void refreshCurrentMonth();
      }, 180);
    }

    const timer = window.setInterval(() => {
      if (!document.hidden) scheduleRefreshCurrentMonth();
    }, 30000);

    return () => {
      if (refreshTimeoutRef.current !== null) {
        window.clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }

      window.clearInterval(timer);
    };
  }, [monthKey, todayKey, userId, fetchMonthLogs]);

  const logsByDate = useMemo(() => groupLogs(logs), [logs]);

  function summarize(through?: string): DashboardStatSummary {
    const presentDays = new Set<string>();
    const leaveDays = new Set<string>();
    const wfhDays = new Set<string>();

    for (const [dateKey, dateLogs] of logsByDate) {
      if (through && dateKey > through) continue;
      for (const log of dateLogs) {
        if (log.event_type === "IN" || log.event_type === "OUT") {
          presentDays.add(dateKey);
        }

        if (log.event_type === "LEAVE" && !isWeeklyOffLog(log)) {
          leaveDays.add(dateKey);
        }

        if (log.event_type === "WFH") {
          wfhDays.add(dateKey);
        }
      }
    }

    return {
      presentDays: presentDays.size,
      leaveDays: leaveDays.size,
      wfhDays: wfhDays.size,
    };
  }
  const stats = summarize();
  const recordedStats = todayKey.startsWith(monthKey) ? summarize(todayKey) : stats;

  const leaveEntries = useMemo<DashboardListEntry[]>(() => {
    const grouped = new Map<string, string[]>();
    for (const log of logs) {
      if (log.event_type !== "LEAVE" || isWeeklyOffLog(log)) continue;
      const dateKey = attendanceDateKey(log.event_time);
      const labels = grouped.get(dateKey) ?? [];
      labels.push(log.leave_category || log.event_label || "Leave");
      grouped.set(dateKey, labels);
    }
    return [...grouped.entries()].map(([dateKey, labels]) => ({
      dateKey,
      dateLabel: getShortDateLabel(dateKey),
      detail: labels.join(", "),
    }));
  }, [logs]);

  const presentEntries = useMemo<DashboardListEntry[]>(() => {
    const grouped = new Set<string>();

    for (const log of logs) {
      if (log.event_type !== "IN" && log.event_type !== "OUT") {
        continue;
      }

      grouped.add(attendanceDateKey(log.event_time));
    }

    return [...grouped]
      .sort((left, right) => left.localeCompare(right))
      .map((dateKey) => ({
        dateKey,
        dateLabel: getShortDateLabel(dateKey),
        detail: "Present",
      }));
  }, [logs]);

  const wfhEntries = useMemo<DashboardListEntry[]>(() => {
    const grouped = new Set<string>();

    for (const log of logs) {
      if (log.event_type !== "WFH") {
        continue;
      }

      grouped.add(attendanceDateKey(log.event_time));
    }

    return [...grouped].map((dateKey) => ({
      dateKey,
      dateLabel: getShortDateLabel(dateKey),
    }));
  }, [logs]);

  const adjacentLogs = useMemo(
    () => groupLogs(samples ?? (neighbor && extra?.month === neighbor ? extra.rows ?? [] : [])),
    [neighbor, extra, samples],
  );

  const { calendarCells, calendarRowCount } = useMemo(() => {
    const [year, month] = monthKey.split("-").map(Number);
    const firstDay = new Date(year, month - 1, 1);
    const firstWeekday = firstDay.getDay();
    const totalDays = new Date(year, month, 0).getDate();
    const previousMonthDays = new Date(year, month - 1, 0).getDate();
    const totalGridCells = Math.ceil((firstWeekday + totalDays) / 7) * 7;
    const cells: CalendarCell[] = [];

    for (let index = 0; index < totalGridCells; index += 1) {
      const relativeDay = index - firstWeekday + 1;
      let date: Date;
      let inCurrentMonth = true;

      if (relativeDay <= 0) {
        date = new Date(year, month - 2, previousMonthDays + relativeDay);
        inCurrentMonth = false;
      } else if (relativeDay > totalDays) {
        date = new Date(year, month - 1, relativeDay);
        inCurrentMonth = false;
      } else {
        date = new Date(year, month - 1, relativeDay);
      }

      const dateKey = getDateKey(date);
      const sourceDayLogs = logsByDate.get(dateKey) ?? adjacentLogs.get(dateKey) ?? [];
      const dayLogs = hasHydrated
        ? sourceDayLogs.filter((log) => !isAutoWeeklyOffLog(log))
        : sourceDayLogs;
      const hasPresent = dayLogs.some(
        (log) => log.event_type === "IN" || log.event_type === "OUT",
      );
      const hasWeeklyOff =
        dayLogs.some((log) => isWeeklyOffLog(log)) ||
        (hasHydrated && settingsState.recurringRules.some(rule => doesRecurringRuleMatchDate(dateKey, rule)));
      const hasLeave = dayLogs.some(
        (log) => log.event_type === "LEAVE" && !isWeeklyOffLog(log),
      );
      const hasWfh = dayLogs.some((log) => log.event_type === "WFH");
      const badges: CalendarBadge[] = [];

      for (const log of dayLogs) {
        if (log.event_type === "IN" || log.event_type === "OUT") {
          badges.push({
            label: `${log.event_type === "IN" ? "In" : "Out"} ${getTimeLabel(log.event_time)}`,
            tone: log.event_type === "IN" ? "present-in" : "present-out",
          });
        } else if (log.event_type === "LEAVE" && !isWeeklyOffLog(log)) {
          badges.push({ label: log.leave_category || log.event_label || "Leave", tone: "leave" });
        } else if (log.event_type === "WFH") {
          badges.push({ label: "WFH", tone: "wfh" });
        }
      }

      if (hasWeeklyOff) {
        badges.push({ label: "Weekly Off", tone: "weekoff" });
      }

      cells.push({
        dateKey,
        dayNumber: date.getDate(),
        inCurrentMonth,
        isToday: dateKey === todayKey,
        planned: dateKey > todayKey,
        hasPresent,
        hasLeave,
        hasWeeklyOff,
        hasWfh,
        badges,
      });
    }

    return {
      calendarCells: cells,
      calendarRowCount: totalGridCells / 7,
    };
  }, [adjacentLogs, settingsState.recurringRules, hasHydrated, logsByDate, monthKey, todayKey]);

  const pinned = desktop && range === "Month" && !activity;
  const detailKey = selectedDateKey ?? (pinned ? focusDate : null);
  const average = useMemo(() => averageDay(samples ?? todayMonthLogs, todayKey, now),
    [samples, todayMonthLogs, todayKey, now]);
  const todayRows = useMemo(() =>
    (samples ?? todayMonthLogs).filter(row => attendanceDateKey(row.event_time) === todayKey),
    [samples, todayMonthLogs, todayKey]);
  const days = useMemo(() => {
    const result = new Map<string, ReturnType<typeof workday>>();
    for (const [key, rows] of logsByDate) {
      result.set(key, workday(rows, samples && key > todayKey ? Infinity : now, key === todayKey));
    }
    return result;
  }, [logsByDate, now, todayKey, samples]);
  const hours = (key: string) => {
    const day = days.get(key);
    return day?.sessions.length ? durationLabel(day.total) : undefined;
  };

  const selectedDateDetail = useMemo<SelectedDateDetail | null>(() => {
    if (!detailKey) {
      return null;
    }

    const sourceDayLogs = logsByDate.get(detailKey) ?? [];
    const dayLogs = hasHydrated
      ? sourceDayLogs.filter((log) => !isAutoWeeklyOffLog(log))
      : sourceDayLogs;
    const entries: SelectedDateDetail["entries"] = dayLogs.flatMap((log) => {
      if (
        log.event_type !== "IN" &&
        log.event_type !== "OUT" &&
        log.event_type !== "LEAVE" &&
        log.event_type !== "WFH"
      ) {
        return [];
      }

      return [
        {
          id: log.id,
          deletable: !isAutoWeeklyOffLog(log),
          ...getSelectedDateEntry(log),
          reason: log.event_type === "IN" || log.event_type === "OUT" ? log.event_label ?? undefined : undefined,
        },
      ];
    });

    if (
      hasHydrated &&
      settingsState.recurringRules.some(rule => doesRecurringRuleMatchDate(detailKey, rule)) &&
      !entries.some((entry) => entry.tone === "weekoff")
    ) {
      entries.push({
        id: Number.MIN_SAFE_INTEGER,
        deletable: false,
        tone: "weekoff",
        title: "Leave",
        meta: "Weekly Off",
      });
    }

    return {
      label: getLongDateLabel(detailKey),
      entries,
    };
  }, [settingsState.recurringRules, hasHydrated, logsByDate, detailKey]);

  const period = range.toLowerCase();
  const monthLabel = {
    Year: monthKey.slice(0, 4),
    Month: getMonthLabel(monthKey),
    Day: getShortDateLabel(focusDate) + " " + focusDate.slice(0, 4),
    Week: getShortDateLabel(first) + " – " + getShortDateLabel(last),
  }[range];

  function goToToday() {
    setAnchor(todayKey);
    setActivePanel(null);
    openMonth(todayKey.slice(0, 7));
  }

  const toolbar = (
    <>
      <div className="app-attendance-month-nav">
        <button type="button" className="app-attendance-today-button" onClick={goToToday}>
          Today
        </button>
        <button
          type="button"
          className="app-attendance-nav-button"
          onClick={() => movePeriod(-1)}
          aria-label={`Previous ${period}`}
        >
          &#8249;
        </button>
        <span className="app-attendance-month-label">{monthLabel}</span>
        <button
          type="button"
          className="app-attendance-nav-button"
          onClick={() => movePeriod(1)}
          aria-label={`Next ${period}`}
        >
          &#8250;
        </button>
      </div>

      {!phone && <ViewControls activity={activity} onActivity={setActivity} />}
    </>
  );

  const showToday = phone && tab === "Today";
  const sidePanel = activePanel ?? (pinned ? "activity" : renderedPanel);

  const header = (
      <DashboardTopPanel
        preview={samples !== null}
        phoneTitle={phone ? tab==="Calendar" ? monthLabel : showToday ? "Hi, "+firstName : "Activity" : undefined}
        firstName={firstName}
        localDateTime={phone && !showToday ? tab==="Calendar" ? "Tap a day for details" : getMonthLabel(monthKey) : !hasHydrated || desktop || phone ? new Intl.DateTimeFormat("en-GB", {
          weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: APP_TIMEZONE,
        }).format(attendanceInstant(todayKey + "T12:00:00")) : localDateTime}
        identityName={identityName}
        email={email}
        userInitial={userInitial}
        activePanel={activePanel}
        onToggleSettings={() => togglePanel("settings")}
      />

  );

  // The viewport and localhost preview are both resolved on mount.
  if (!hasHydrated) {
    return (
      <>
        {header}
        <div className="attendance-pending" role="status" aria-label="Loading attendance">
          <div />
          <div />
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      {(desktop || showToday) && <>
        <WorkdaySummary
          monthKey={monthKey}
          monthLabel={getMonthLabel(monthKey)}
          average={average}
          desktop={desktop}
          day={workday(todayRows, now, true)}
          now={now}
          today={todayKey}
          stats={recordedStats}
          loading={!now}
          loadingTotals={!now || (samples === null && loadingMonth)}
          total={Array.from(days).reduce((sum, [key, day]) => key <= todayKey ? sum + day.total : sum, 0)}
          onPunch={(type, time) => handleAddEntry(todayKey, { type, time })}
        />
        {desktop && <div className="attendance-toolbar">{toolbar}</div>}
        {showToday && <section className="phone-week">
          <div className="app-eyebrow">Last 7 days</div>
          <div>{Array.from({length:7},(_,i)=>{
            const date=getDateFromDateKey(todayKey);
            date.setDate(date.getDate()-6+i);
            const key=getDateKey(date);
            const rows=samples ?? initialMonthCache[key.slice(0,7)] ?? [];
            const day=days.get(key) ?? workday(rows.filter(r=>attendanceDateKey(r.event_time)===key),now,key===todayKey);
            const minutes=Math.floor(day.total/60000);
            return <span key={key}>{minutes>0 && Math.floor(minutes/60)+":"+pad(minutes%60)}
              <i data-empty={!minutes} style={{height: Math.max(3,Math.min(100,minutes/7))+"%"}}/>
              {DAY_LABELS[date.getDay()][0]}</span>;
          })}</div>
        </section>}
      </>}
      {phone && <PhoneTabs tab={tab} select={next=>{
        setTab(next);setActivePanel(null);setSelectedDateKey(null);
        setRange("Month");setActivity(next==="Activity");
        if(next==="Today")goToToday();
        window.scrollTo(0,0);
      }}/> }
      <section className="app-attendance-board" data-panel-open={pinned || isRightPanelOpen}>
        {!phone && <DashboardLeftPanel
          toolbar={
            <>
              {toolbar}
              {range !== "Month" && (
                <small className="attendance-summary-month">{getMonthLabel(monthKey)} summary</small>
              )}
            </>
          }
          summaryLabel={getMonthLabel(monthKey) + " summary"}
          stats={stats}
          presentEntries={presentEntries}
          leaveEntries={leaveEntries}
          wfhEntries={wfhEntries}
          onAddLeave={() => openQuickAction("leave")}
          onAddWfh={() => openQuickAction("wfh")}
        />}
        {phone && !showToday && <div className="phone-period">{toolbar}</div>}
        <div className="app-attendance-main-stage">
          {showToday ? null : phone && range==="Month" ? (
            <PhoneMonth cells={calendarCells} stats={recordedStats} hours={key => key <= todayKey ? hours(key) : undefined} activity={tab==="Activity"} select={handleDateCellClick} loading={loadingMonth}/>
          ) : range === "Year" ? (
            <YearCalendar
              year={Number(monthKey.slice(0, 4))}
              today={todayKey}
              weekdays={DAY_LABELS}
              onMonth={month => {
                setRange("Month");
                setAnchor(month + "-01");
                openMonth(month);
              }}
              onDate={key => {
                setRange("Month");
                setAnchor(key);
                openMonth(key.slice(0, 7), key);
                setActivePanel("activity");
              }}
            />
          ) : range === "Month" && !activity ? (
            <DashboardMiddlePanel
              dayLabels={DAY_LABELS}
              calendarCells={desktop ? calendarCells.map(cell => {
                const day = days.get(cell.dateKey);
                const status = cell.badges.find(b => b.tone === "leave" || b.tone === "wfh");
                return {
                  ...cell,
                  duration: cell.hasWeeklyOff ? "Off day" : undefined,
                  badges: status ? [status] : cell.hasPresent ? [{
                    tone: "present-in" as const,
                    label: day?.start !== undefined ? cell.isToday ? "Checked in" : "Missing out"
                      : day?.sessions.length ? "In office" : "Check-out",
                  }] : [],
                };
              }) : calendarCells}
              calendarRowCount={calendarRowCount}
              loadingMonth={loadingMonth}
              selectedDateKey={detailKey}
              onDateClick={handleDateCellClick}
            />
          ) : neighbor && extra?.month === neighbor && !extra.rows ? (
            <p role="alert">Could not load the full week.</p>
          ) : (
            <AttendanceAgenda
              days={calendarCells.filter(cell => range === "Month" ? cell.inCurrentMonth :
                range === "Day" ? cell.dateKey === focusDate : cell.dateKey >= first && cell.dateKey <= last)}
              activity={activity}
              range={range}
              selected={selectedDateKey}
              onSelect={handleDateCellClick}
              loading={loadingMonth || Boolean(neighbor && extra?.month !== neighbor)}
            />
          )}

          <DashboardRightPanel
            activePanel={sidePanel}
            isOpen={pinned || Boolean(sidePanel && isRightPanelOpen)}
            pinned={pinned}
            phone={phone}
            duration={detailKey && detailKey <= todayKey ? hours(detailKey) : undefined}
            shortDate={pinned && detailKey ? new Intl.DateTimeFormat("en-GB", {
              weekday: "short", day: "numeric", month: "short", timeZone: APP_TIMEZONE,
            }).format(attendanceInstant(detailKey + "T12:00:00")) : undefined}
            onQuickAction={openQuickAction}
            selectedDateDetail={selectedDateDetail}
            selectedDateKey={detailKey}
            settingsState={settingsState}
            deletingEntryId={deletingEntryId}
            deleteEntryError={deleteEntryError}
            onClose={() => setActivePanel(null)}
            onCloseActivity={() => {
              setDeleteEntryError("");
              setActivePanel(null);
              setSelectedDateKey(null);
            }}
            onDeleteEntry={handleDeleteEntry}
            onAddEntry={handleAddEntry}
            onSettingsSaved={handleSettingsSaved}
          />
        </div>
      </section>

      {quickAction && (
        <RecordDialog
          open
          titleId="dashboard-quick-action-title"
          onDismiss={() => { if (!quickSaving) setQuickAction(null); }}
        >
          <div className="app-attendance-add-record-form">
            <h2 className="app-attendance-add-record-trigger-label" id="dashboard-quick-action-title">
              {quickAction === "leave" ? "Add leave" : "Add work from home"}
            </h2>
            <div className="app-attendance-record-fields">
              <label className="app-field">
                <span>Date</span>
                <input
                  className="app-input"
                  type="date"
                  value={quickDate}
                  onChange={(event) => setQuickDate(event.target.value)}
                />
              </label>

              {quickAction === "leave" && (
                  <label className="app-field">
                    <span>Leave type</span>
                    <Dropdown
                      className="app-input"
                      value={quickLeaveCategory}
                      onChange={(event) => setQuickLeaveCategory(event.target.value as LeaveCategory)}
                    >
                      {LEAVE_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </Dropdown>
                  </label>

              )}
            </div>
            {quickAction === "leave" && (
              <label className="app-field">
                <span>Note</span>
                <input
                  className="app-input"
                  type="text"
                  placeholder="Optional note"
                  value={quickLeaveNote}
                  onChange={(event) => setQuickLeaveNote(event.target.value)}
                />
              </label>
            )}
            {quickError && <div role="alert" className="app-attendance-add-record-error">{quickError}</div>}
            <div className="app-attendance-add-record-actions">
              <button
                type="button"
                className="app-button app-button-secondary app-button-compact"
                disabled={quickSaving}
                onClick={() => setQuickAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="app-button app-button-primary app-button-compact"
                disabled={quickSaving}
                onClick={saveQuickAction}
              >
                {quickSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </RecordDialog>
      )}
    </>
  );
}
