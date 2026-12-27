"use client";

import { useId, useEffect, useRef, useState } from "react";
import styles from "../home.module.css";

const stages = [
  { label: "Choose the area around your office.", badge: null },
  { label: "You arrive at 9:02 AM. WHIM checks you in.", badge: "9:02 AM" },
  { label: "You leave at 6:14 PM. WHIM checks you out.", badge: "6:14 PM" },
  { label: "That’s 9 hours and 12 minutes at work.", badge: null },
];

const mapEvents = [
  { label: "Check-in", time: stages[1].badge },
  { label: "Check-out", time: stages[2].badge },
];

const arrival =
  "M70 375 L56 311 Q54 299 66 296 L219 264 Q231 262 229 250 L220 210";
const departure =
  "M220 210 L229 250 Q231 262 219 264 L66 296 Q54 299 56 311 L70 375";

export function WorkdayMap({ compact = false }: { compact?: boolean } = {}) {
  const id = useId();
  const [{ stage, replay }, setStage] = useState({
    stage: 0,
    replay: 0,
  });
  const arriving = compact ? stage === 0 : stage === 1;
  const leaving = compact ? stage === 1 : stage === 2;
  const summary = stage === 3;
  const map = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPlaying(!motion.matches);
    syncMotion();
    motion.addEventListener("change", syncMotion);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.intersectionRatio >= 0.4),
      { threshold: 0.4 },
    );
    if (map.current) observer.observe(map.current);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", syncMotion);
    };
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const timer = window.setInterval(
      () => {
        if (document.hidden) return;
        setStage(({ stage, replay }) => ({
          stage: (stage + 1) % (compact ? mapEvents.length : stages.length),
          replay: replay + 1,
        }));
      },
      compact ? 7000 : 5000,
    );
    return () => window.clearInterval(timer);
  }, [playing, visible, compact]);

  return (
    <>
      {!compact && (
        <div className={styles.steps}>
          <div role="group" aria-label="Example day">
            {stages.map(({ label }, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={stage === i}
                onClick={() => {
                  setPlaying(false);
                  setStage((previous) => ({
                    stage: i,
                    replay: previous.replay + 1,
                  }));
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <figure
        ref={map}
        className={styles.map}
        aria-label="Office area and example workday"
      >
        <svg viewBox="0 0 440 420" aria-hidden="true">
          <defs>
            <radialGradient id={id + "streets"}>
              <stop offset="55%" stopColor="var(--track)" />
              <stop offset="100%" stopColor="var(--track)" stopOpacity="0" />
            </radialGradient>
            <clipPath id={id + "edge"}>
              <circle cx="220" cy="210" r="209" />
            </clipPath>
          </defs>
          <circle cx="220" cy="210" r="210" fill={`url(#${id}streets)`} />
          <g
            clipPath={`url(#${id}edge)`}
            fill="none"
            stroke="var(--paper)"
            strokeWidth="3"
          >
            <g transform="rotate(-12 220 210)">
              <path d="M-20 34H440M0 102H370V0M50 157H236M0 214H160M280 214H450M0 336H382M90 384H450M61 0V231M61 278V440M126 0V157M126 335V440M281 37V440M356 102V357M399 160V440" />
              <path strokeWidth="9" d="M220 0V440M0 258H440" />
            </g>
          </g>
          <g key={replay}>
            {!summary && (
              <circle
                className={!compact && stage === 0 ? styles.radius : undefined}
                cx="220"
                cy="210"
                r="121"
                stroke="var(--orange)"
                strokeWidth="1.5"
                fill="var(--orange)"
                fillOpacity=".12"
              />
            )}
            {summary ? (
              <g textAnchor="middle" fill="var(--ink)">
                <circle
                  cx="220"
                  cy="210"
                  r="121"
                  fill="var(--paper)"
                  stroke="var(--track)"
                  strokeWidth="4"
                />
                <circle
                  className={styles.route}
                  cx="220"
                  cy="210"
                  r="121"
                  fill="none"
                  stroke="var(--orange)"
                  strokeWidth="4"
                  pathLength="1"
                  transform="rotate(-90 220 210)"
                />
                <text x="220" y="171" fontSize="15">
                  Time at work
                </text>
                <text
                  className={styles.total}
                  x="220"
                  y="222"
                  fontSize="39"
                  fontWeight="650"
                >
                  9h 12m
                </text>
                <text x="220" y="256" fontSize="15">
                  9:02 AM – 6:14 PM
                </text>
              </g>
            ) : (
              <circle
                cx="220"
                cy="210"
                r="9"
                fill="var(--ink)"
                stroke="var(--paper)"
                strokeWidth="3"
              />
            )}
            {(arriving || leaving) && (
              <g fill="none" strokeLinecap="round">
                <path
                  d={arrival}
                  stroke="var(--ink)"
                  opacity=".16"
                  strokeWidth="3"
                />
                <path
                  className={styles.route}
                  d={leaving ? departure : arrival}
                  pathLength="1"
                  stroke="var(--ink)"
                  strokeWidth="3"
                />
                {[20, 14].map((width) => (
                  <path
                    key={width}
                    className={styles.traveller}
                    d={leaving ? departure : arrival}
                    pathLength="1"
                    stroke={width === 20 ? "white" : "var(--orange)"}
                    strokeWidth={width}
                    strokeDasharray=".001 2"
                    strokeDashoffset="-.999"
                  />
                ))}
              </g>
            )}
            {!compact && !summary && (
              <text
                x="220"
                y="187"
                textAnchor="middle"
                fontSize="15"
                fontWeight="650"
                fill="var(--ink)"
              >
                Your office
              </text>
            )}
            {!compact && stages[stage].badge && (
              <g
                transform={`translate(${leaving ? 148 : 220} ${leaving ? 375 : 300})`}
              >
                <g className={styles.badge}>
                  <rect
                    x="-50"
                    y="-18"
                    width="100"
                    height="36"
                    rx="18"
                    fill="var(--ink)"
                  />
                  <text
                    textAnchor="middle"
                    y="5"
                    fill="var(--badge-text, white)"
                    fontWeight="600"
                    fontSize="15"
                  >
                    {stages[stage].badge}
                  </text>
                </g>
              </g>
            )}
          </g>
        </svg>
        {compact && (
          <figcaption>
            {mapEvents.map(({ label, time }, index) => (
              <span key={label} data-active={stage === index}>
                {label} · {time}
              </span>
            ))}
          </figcaption>
        )}
      </figure>
    </>
  );
}
