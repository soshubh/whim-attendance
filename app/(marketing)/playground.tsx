"use client";

import {
  ArrowDown01Icon,
  HelpCircleIcon,
  SmartPhone01Icon,
  ArrowRight02Icon,
  Building03Icon,
  Download01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import Image from "next/image";
import { preferredSetupPlatform } from "@/lib/attendance-platform";
import { platforms } from "../platforms";
import { colors, defaults, limits, design as bundledDesign, parseAppearance, validDesign } from "@/lib/design";
import { Picker, contrast } from "./color";
import {
  Fragment,
  useEffect,
  useState,
  useRef,
  type CSSProperties,
  type ComponentProps,
} from "react";
import { useTheme } from "@/components/ui/theme-provider";
import { Appearance, defaultCanvas, fonts, useAppearance } from "../appearance";
import { WorkdayMap } from "./components/workday-map";
import s from "./playground.module.css";

const questions = [
  {
    question: "Do I need to install an app?",
    answer:
      "Android uses the WHIM app. On iPhone, use Apple Shortcuts with your private arrival and departure links. You can open your dashboard in a browser on either phone.",
  },
  {
    question: "How do I sign in?",
    answer:
      "Enter your email address and use the one-time code WHIM sends to your inbox.",
  },
  {
    question: "What if I miss a check-in or check-out?",
    answer:
      "Select the date on your dashboard and add the missing time. If you entered the wrong time, delete that entry from the day’s activity and add the correct one.",
  },
  {
    question: "Can I set different days off each week?",
    answer:
      "In Settings, choose a weekday under Weekly off days. You can take every Saturday off, for example, or just the second and fourth Saturdays of each month.",
  },
];

const previews = ["Office area", "Timeline", "Calendar"];
const panelCount = previews.length + platforms.length;
const week = [
  ["Mon", "Office", "9:02 AM – 6:14 PM"],
  ["Tue", "Work from home", "Remote work"],
  ["Wed", "Office", "9:15 AM – 5:30 PM"],
  ["Thu", "Leave", "Day off"],
  ["Fri", "Office", "8:55 AM – 5:10 PM"],
  ["Sat", "Weekly off", "Every Saturday"],
  ["Sun", "Weekly off", "Every Sunday"],
];

function PlatformAction({
  platform,
  className,
}: {
  platform: (typeof platforms)[number];
  className?: string;
}) {
  const download = platform.id === "android";
  return (
    <a
      className={className}
      href={platform.href}
      download={download || undefined}
    >
      {platform.action}
      <HugeiconsIcon
        aria-hidden="true"
        icon={download ? Download01Icon : ArrowRight02Icon}
        strokeWidth={2}
        className="size-4 shrink-0"
      />
    </a>
  );
}

function Calendar() {
  const [day, select] = useState(0);
  return (
    <div className={s.demo}>
      <p>June 2026</p>
      <div className={s.week}>
        {week.map(([name], i) => (
          <button key={name} aria-pressed={i === day} onClick={() => select(i)}>
            {name}
            <strong>{i + 1}</strong>
          </button>
        ))}
      </div>
      <div aria-live="polite">
        <p>
          June {day + 1} · {week[day][1]}
        </p>
        <h2>{week[day][2]}</h2>
      </div>
    </div>
  );
}

function PreviewSlider({
  min,
  max,
  value,
  ...props
}: ComponentProps<"input"> & { min: number; max: number; value: number }) {
  const progress = ((value - min) / (max - min)) * 100;
  return (
    <input
      {...props}
      type="range"
      className={s.slider}
      min={min}
      max={max}
      value={value}
      style={{ "--progress": progress + "%" } as CSSProperties}
    />
  );
}

function OfficeArea() {
  const [radius, setRadius] = useState(150);
  return (
    <div className={s.demo}>
      <p>Choose the area around your office.</p>
      <div className={s.boundary} aria-hidden="true">
        <div className={s.ring} style={{ height: (radius / 250) * 96 + "%" }} />
        <HugeiconsIcon icon={Building03Icon} size={24} strokeWidth={2} />
      </div>
      <div className={s.row}>
        <label htmlFor="office-radius">Office radius</label>
        <output htmlFor="office-radius">{radius} m</output>
      </div>
      <PreviewSlider
        id="office-radius"
        min={50}
        max={250}
        step={10}
        value={radius}
        aria-valuetext={radius + " metres"}
        onChange={(event) => setRadius(event.currentTarget.valueAsNumber)}
      />
      <p>WHIM checks you in when you enter and out when you leave.</p>
    </div>
  );
}

function Timeline() {
  const [time, setTime] = useState(552);
  const end = 542 + time;
  return (
    <div className={s.demo}>
      <p>Time at the office</p>
      <h2>
        {Math.floor(time / 60)}h {time % 60}m
      </h2>
      <div className={s.row}>
        <span>9:02 AM</span>
        <span>
          {Math.floor(end / 60) % 12 || 12}:{String(end % 60).padStart(2, "0")}{" "}
          {end >= 720 ? "PM" : "AM"}
        </span>
      </div>
      <PreviewSlider
        aria-label="Sample time at the office"
        aria-valuetext={
          Math.floor(time / 60) + " hours " + (time % 60) + " minutes"
        }
        min={0}
        max={720}
        value={time}
        onChange={(e) => setTime(e.currentTarget.valueAsNumber)}
      />
      <p>Move the slider to change your check-out time.</p>
    </div>
  );
}

type Color = keyof typeof colors;
const palette = Object.keys(colors) as Color[];

function Sliders() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M4 2v16M10 2v16M16 2v16M1 11h6M7 6h6M13 14h6" />
    </svg>
  );
}

const labels = {
  noise: "Noise",
  speed: "Noise speed",
  lines: "Scanlines",
  motion: "Motion",
  borders: "Borders",
};
const effectsKey = "whim.test.effects";
export function Playground({
  children,
  access = false,
  workspace = false,
  setupDrawer,
}: {
  children: React.ReactNode;
  access?: boolean;
  setupDrawer?: React.ReactNode;
  workspace?: boolean | "attendance";
}) {
  const [design, setDesign] = useState(bundledDesign);
  const { colors } = design;
  useEffect(() => {
    if (workspace !== "attendance") return;
    const controller = new AbortController();
    let etag = "";
    let busy = false;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/design", {
          credentials: "omit", cache: "no-store", signal: controller.signal,
          headers: etag ? { "If-None-Match": etag } : {},
        });
        if (!response.ok) return;
        const next: unknown = await response.json();
        if (validDesign(next)) {
          etag = response.headers.get("etag") ?? "";
          setDesign(next);
        }
      } catch { /* Keep the last working design while offline. */ }
      finally { busy = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [workspace]);
  const { accent, font, save, canvas } = useAppearance();
  const { setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const preferred = mounted
    ? preferredSetupPlatform(navigator.userAgent)
    : null;
  const [error, setError] = useState(false);
  const [active, select] = useState(0);
  const setup = platforms[active - previews.length];
  const panel = useRef<HTMLElement>(null);
  const [manual, setManual] = useState(false);
  const stopRotation = () => setManual(true);
  function showPanel(index: number) {
    stopRotation();
    select(index);
    if (window.matchMedia("(max-width: 720px)").matches) {
      panel.current?.scrollIntoView({ block: "start" });
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const drawerTitle = setupDrawer ? "iPhone setup" : "Common questions";
  const faq = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(0);
  useEffect(() => {
    if (setupDrawer) return;
    function syncFaq() {
      if (location.hash === "#faq") faq.current?.showModal();
      else faq.current?.close();
    }
    syncFaq();
    window.addEventListener("hashchange", syncFaq);
    return () => window.removeEventListener("hashchange", syncFaq);
  }, [setupDrawer]);
  const [fx, adjust] = useState(defaults);
  useEffect(() => {
    const preview = panel.current;
    if (!preview || manual || !fx.motion) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let timer: number | undefined;
    function syncRotation() {
      window.clearInterval(timer);
      if (!visible || motion.matches || document.hidden) return;
      timer = window.setInterval(() => {
        select((current) => (current + 1) % previews.length);
      }, 6000);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.25;
        syncRotation();
      },
      { threshold: 0.25 },
    );
    observer.observe(preview);
    motion.addEventListener("change", syncRotation);
    document.addEventListener("visibilitychange", syncRotation);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      motion.removeEventListener("change", syncRotation);
      document.removeEventListener("visibilitychange", syncRotation);
    };
  }, [manual, fx.motion]);

  const [notice, notify] = useState("");
  const [shared, setShared] = useState("");
  useEffect(() => {
    queueMicrotask(() => setMounted(true));
    try {
      const query = new URLSearchParams(location.hash.slice(1));
      const sharedColor = query.get("preview") || "";
      const fromLink = /^#[a-f0-9]{6}$/i.test(sharedColor);
      const data = JSON.parse(
        (fromLink ? query.get("fx") : localStorage.getItem(effectsKey)) || "{}",
      );
      const next = { ...defaults };
      for (const k of Object.keys(next) as (keyof typeof defaults)[]) {
        if (Number.isInteger(data[k]) && data[k] >= 0 && data[k] <= limits[k])
          next[k] = data[k];
      }
      queueMicrotask(() => {
        adjust(next);
        if (fromLink) setShared(sharedColor);
      });
    } catch {}
  }, []);
  const current = palette.find((c) => c === canvas);
  const paper =
    shared ||
    (current
      ? colors[current][0]
      : canvas && /^#[a-f0-9]{6}$/i.test(canvas)
        ? canvas
        : colors[defaultCanvas][0]);
  const ink = contrast(paper);
  const swatches = (
    <div className={s.palette}>
      {palette.map((c) => (
        <button
          key={c}
          aria-label={c}
          title={c}
          aria-pressed={paper === colors[c][0]}
          style={{ backgroundColor: colors[c][0] }}
          onClick={() => choose(c)}
        />
      ))}
    </div>
  );
  function custom(hex: string) {
    setShared("");
    setError(!save(accent, font, hex));
  }
  const revision = useRef<number | null>(null);
  const account = useRef("");
  useEffect(() => {
    if (workspace !== "attendance") return;
    let active = true;
    async function load() {
      if (dialog.current?.open && revision.current !== null) return;
      try {
        const response = await fetch("/api/appearance", { cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!active || (account.current === data.userId && data.updatedAt <= (revision.current ?? -1))) return;
        if (dialog.current?.open && data.updatedAt > 0) {
          notify("Reopen appearance after reloading to sync your saved theme.");
          return;
        }
        account.current = data.userId;
        revision.current = data.updatedAt;
        if (location.hash.includes("preview=")) return;
        const theme = parseAppearance(data.appearance);
        if (!theme) return;
        save(theme.accent, theme.font, theme.canvas);
        adjust(theme.fx);
        localStorage.setItem(effectsKey, JSON.stringify(theme.fx));
        setTheme(contrast(colors[theme.canvas as Color]?.[0] ?? theme.canvas) === "#fff" ? "dark" : "light");
      } catch { if (active) notify("Could not load account appearance"); }
    }
    void load();
    window.addEventListener("focus", load);
    return () => { active = false; window.removeEventListener("focus", load); };
    // Subscribe once per workspace. save writes directly to browser storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace]);

  async function persist() {
    try {
      localStorage.setItem(effectsKey, JSON.stringify(fx));
      if (shared) custom(shared);
      if (workspace === "attendance") {
        try {
          const response = await fetch("/api/appearance", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: account.current, updatedAt: revision.current,
              appearance: { accent, font, canvas: shared || canvas || defaultCanvas, fx } }),
          });
          if (response.status === 409) return notify("Appearance changed elsewhere. Reload before saving.");
          if (!response.ok) throw new Error();
          revision.current = (await response.json()).updatedAt;
          notify("Saved to your account");
        } catch { notify("Saved locally. Account sync failed. Try again."); }
      } else notify("Saved in this browser");
    } catch {
      notify("Storage unavailable");
    }
  }
  async function share() {
    const link = new URL(workspace ? "/" : location.pathname, location.origin);
    link.hash = new URLSearchParams({
      preview: paper,
      fx: JSON.stringify(fx),
    }).toString();
    try {
      await navigator.clipboard.writeText(link.href);
      notify("Preview color and effects link copied");
    } catch {
      notify(link.href);
    }
  }
  function reset() {
    if (new URLSearchParams(location.hash.slice(1)).has("preview")) {
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
    }
    setShared("");
    adjust(defaults);
    setTheme(contrast(colors[defaultCanvas][0]) === "#fff" ? "dark" : "light");
    setError(!save("Orange", "WHIM", defaultCanvas));
    try {
      localStorage.removeItem(effectsKey);
    } catch {}
    notify("Preferences reset");
  }
  const open = () => dialog.current?.showModal();
  function choose(c: Color) {
    setShared("");
    const neutral = c === "Black" || c === "White";
    setTheme(contrast(colors[c][0]) === "#fff" ? "dark" : "light");
    setError(!save(neutral ? accent : c, font, c));
  }
  const appearanceButton = (
    <button className={s.appearanceButton} onClick={open} aria-label="Customize appearance">
      <Sliders />
    </button>
  );
  const header = (
    <header className={s.header}>
      <Link href="/" aria-label="WHIM home">
        <Image src="/brand/FBFLogo-OR.png" alt="" width={40} height={40} />
        <span>
          WHIM<span>Automatic attendance</span>
        </span>
      </Link>
      {appearanceButton}
    </header>
  );
  return (
    <div
      className={s.canvas}
      data-static={!fx.motion}
      style={
        {
          "--whim-summary": design.calendar.showSummary ? "grid" : "none",
          "--whim-date-size": design.calendar.dateSize + "px",
          "--whim-chip-size": design.calendar.chipSize + "px",
          "--whim-weekday-size": design.calendar.weekdaySize + "px",
          "--whim-spacing": design.spacing + "px",
          "--whim-chip-height": design.chipHeight + "px",
          "--whim-field-height": design.fieldHeight + "px",
          "--paper": paper,
          "--status-present": design.status.present,
          "--status-departure": design.status.departure,
          "--status-leave": design.status.leave,
          "--status-remote": design.status.remote,
          "--whim-radius": design.radius + "px",
          "--ink": ink,
          "--noise": fx.noise / 100,
          "--lines": fx.lines / 100,
          "--speed": fx.speed ? 1 / fx.speed + "s" : "0s",
          "--edge": fx.borders + "%",
          "--duration": (1450 * fx.motion) / 100 + "ms",
        } as CSSProperties
      }
    >
      {!access && !workspace && <Appearance />}
      {workspace ? (
        <div id="whim-workspace" className={s.workspace} data-view={workspace} style={{ colorScheme: ink === "#fff" ? "dark" : "light" }}>
          {workspace === "attendance" ? appearanceButton : header}
          {children}
        </div>
      ) : access ? (
        <div className={`${s.grid} ${s.access}`}>
          {header}
          {children}
          <footer>
            <span>© WHIM</span>
            <Link href="/">Home</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </footer>
        </div>
      ) : (
        <div className={s.grid}>
          <section className={s.intro}>
            {header}
            <h1>
              Walk in. Walk out. <strong>WHIM</strong> records your arrivals and
              departures and brings your workday into one calendar.
            </h1>
            <p>
              Set up WHIM once on Android or use Shortcuts on iPhone. Your phone
              checks you in and out automatically.
            </p>
            <p>
              Review each day, add a missed entry and plan leave or work from
              home. Your calendar keeps it all together.
            </p>
          </section>
          <section id="how-it-works" tabIndex={-1} className={s.activity}>
            <h2>Workday</h2>
            <div aria-hidden="true" className={s.bars}>
              {Array.from({ length: 48 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    height:
                      12 +
                      ((i * 17) % 31) +
                      Math.round(38 * Math.sin(i / 7) ** 2) +
                      "%",
                  }}
                />
              ))}
            </div>
            <strong>9h 12m</strong>
            <p>9:02 AM – 6:14 PM</p>
          </section>
          <div className={s.office}>
            <WorkdayMap compact />
          </div>
          {platforms.map((platform) => (
            <section
              key={platform.id}
              id={platform.id}
              tabIndex={-1}
              className={s.platform}
              data-primary={preferred === platform.id}
            >
              <h2>{platform.name}</h2>
              <p>
                {platform.id === "android"
                  ? "Install WHIM and set your office location in the app."
                  : "Connect your arrival and departure links in Apple Shortcuts."}
              </p>
              <PlatformAction platform={platform} className={s.more} />
            </section>
          ))}
          <section
            id="product"
            tabIndex={-1}
            className={s.list}
            onFocus={stopRotation}
            onClick={stopRotation}
          >
            <h2>Explore WHIM</h2>
            {[...previews, ...platforms.map(({ name }) => name)].map(
              (name, i) => (
                <Fragment key={name}>
                  {i === previews.length && (
                    <h2 id="setup" tabIndex={-1}>
                      Set up your phone
                    </h2>
                  )}
                  <button
                    aria-controls="whim-preview"
                    aria-pressed={active === i}
                    onClick={() => showPanel(i)}
                  >
                    {name}
                    {i < previews.length && (
                      <span>
                        {
                          ["Choose your radius", "Hours at work", "Your week"][
                            i
                          ]
                        }
                      </span>
                    )}
                    <b aria-hidden="true">{active === i ? "●" : "→"}</b>
                  </button>
                </Fragment>
              ),
            )}
          </section>
          <section
            ref={panel}
            onFocus={stopRotation}
            onClick={stopRotation}
            onInput={stopRotation}
            id="whim-preview"
            className={s.play}
            aria-labelledby="preview-title"
          >
            <h2 id="preview-title" aria-live={manual ? "polite" : "off"}>
              {setup
                ? setup.name + " · Setup instructions"
                : previews[active] + " · Interactive preview"}
            </h2>
            <div className={s.stage}>
              {setup ? (
                <div className={s.instructions}>
                  <ol>
                    {setup.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <PlatformAction platform={setup} className={s.more} />
                </div>
              ) : active === 0 ? (
                <OfficeArea />
              ) : active === 1 ? (
                <Timeline />
              ) : (
                <Calendar />
              )}
            </div>
            <div className={s.pager}>
              <span>
                0{active + 1} / 0{panelCount}
              </span>
              <button
                aria-label="Previous preview"
                onClick={() => select((active + panelCount - 1) % panelCount)}
              >
                ←
              </button>
              <button
                aria-label="Next preview"
                onClick={() => select((active + 1) % panelCount)}
              >
                →
              </button>
            </div>
          </section>
          {children}
          <footer>
            <span>© WHIM</span>
            <Link href="/get-access">Sign in</Link>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </footer>
        </div>
      )}
      <button
        type="button"
        className={s.cornerTrigger}
        aria-label={drawerTitle}
        title={drawerTitle}
        aria-haspopup="dialog"
        aria-controls="faq-drawer"
        onClick={() => faq.current?.showModal()}
      >
        <HugeiconsIcon
          icon={setupDrawer ? SmartPhone01Icon : HelpCircleIcon}
          size={20}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>
      <dialog
        id="faq-drawer"
        ref={faq}
        className={`${s.settings} ${s.faq}`}
        data-frost={fx.frost}
        aria-labelledby="faq"
        onClick={(event) => {
          if (event.clientX > event.currentTarget.getBoundingClientRect().right)
            faq.current?.close();
        }}
        onClose={() => {
          if (location.hash === "#faq")
            history.replaceState(
              history.state,
              "",
              location.pathname + location.search,
            );
        }}
      >
        <header className={s.row}>
          <strong id="faq" tabIndex={-1}>
            {drawerTitle}
          </strong>
          <button onClick={() => faq.current?.close()}>
            Close <kbd>Esc</kbd>
          </button>
        </header>
        <div className={setupDrawer ? `${s.body} ${s.setupBody}` : s.body}>
          {setupDrawer ?? questions.map(({ question, answer }, index) => (
            <div key={question} className={s.question}>
              <h2>
                <button
                  aria-expanded={expanded === index}
                  aria-disabled={expanded === index}
                  aria-controls={`answer-${index}`}
                  onClick={() => setExpanded(index)}
                >
                  {question}
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    size={16}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </button>
              </h2>
              <p id={`answer-${index}`} hidden={expanded !== index}>
                {answer}
              </p>
            </div>
          ))}
        </div>
      </dialog>
      <dialog
        ref={dialog}
        className={s.settings}
        data-frost={fx.frost}
        style={{ colorScheme: ink === "#fff" ? "dark" : "light" }}
        aria-label="Make it yours"
        onClick={(e) => {
          if (e.clientX < e.currentTarget.getBoundingClientRect().left)
            dialog.current?.close();
        }}
      >
        <header className={s.row}>
          <strong>Make it yours</strong>
          <button onClick={() => dialog.current?.close()}>
            Close <kbd>Esc</kbd>
          </button>
        </header>
        <div className={s.body}>
          <h3>Background</h3>
          {swatches}
          <Picker color={paper} change={custom} />
          <h3>Typeface</h3>
          <div className={s.choices}>
            {fonts.map((f) => (
              <button
                key={f}
                style={{
                  fontFamily:
                    f === "WHIM"
                      ? "GT Walsheim"
                      : f === "System"
                        ? "system-ui"
                        : f === "Mono"
                          ? "monospace"
                          : f,
                }}
                aria-pressed={font === f}
                onClick={() => setError(!save(accent, f))}
              >
                {f}
              </button>
            ))}
          </div>
          <h3>Finish</h3>
          <div className={s.choices}>
            {["Flat", "Frosted"].map((name, i) => (
              <button
                key={name}
                aria-pressed={fx.frost === i}
                onClick={() => adjust({ ...fx, frost: i })}
              >
                {name}
              </button>
            ))}
          </div>
          <h3>Effects</h3>
          {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
            <label key={k} className={s.effect}>
              {labels[k]}
              <PreviewSlider
                min={0}
                max={limits[k]}
                value={fx[k]}
                onChange={(e) => adjust({ ...fx, [k]: e.target.valueAsNumber })}
              />
              <span>
                {fx[k]}
                {k === "speed" ? "fps" : "%"}
              </span>
            </label>
          ))}
          <p>
            {workspace === "attendance" ? "Save to sync appearance across your devices." : "Colors and typefaces apply across WHIM in this browser. Save to keep your finish and effects."}
          </p>
        </div>
        <footer>
          <output>{error ? "Storage unavailable" : notice}</output>
          <button
            onClick={() => {
              choose(palette[Math.floor(Math.random() * palette.length)]);
              adjust({
                ...fx,
                noise: Math.floor(Math.random() * 40),
              });
            }}
          >
            ↝ Random
          </button>
          <button onClick={reset}>↺ Reset</button>
          <button onClick={persist}>Save</button>
          <button onClick={share}>Share ↗</button>
        </footer>
      </dialog>
    </div>
  );
}
