import Image from "next/image";
import Link from "next/link";
import { LandingAnchor } from "./components/landing-anchor";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { database } from "@/lib/rushdb";
import release from "@/release.json";
import { Brand } from "./components/navigation";
import styles from "./home.module.css";

type ProductUpdate = {
  meta: string;
  date: string;
  title: string;
  copy: string;
};

async function getProductUpdates(): Promise<ProductUpdate[]> {
  try {
    const admin = database();
    const { data, error } = await admin
      .from("product_updates")
      .select("meta, title, copy, published_at")
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(6);

    if (error || !data?.length) {
      return [];
    }

    return data.map((update) => {
      const publishedDate = new Date(update.published_at as string);

      return {
        meta: update.meta,
        date: new Intl.DateTimeFormat("en-IN", {
          dateStyle: "medium",
        }).format(publishedDate),

        title: update.title,
        copy: update.copy,
      };
    });
  } catch {
    return [];
  }
}

// Platform marks from Simple Icons v16.42.0.
const platforms = [
  {
    id: "android",
    name: "Android",
    icon: "android",
    steps: [
      "Install WHIM on Android 8 or later with Google Play services. Sign in with your email.",
      "Find your office on the map, adjust the pin and set your radius.",
      "Allow precise location all the time and enable automation. WHIM records arrivals and departures in the background.",
    ],
    action: `Download APK · v${release.version}`,
    href: `/WHIM-Attendance-${release.version}.apk`,
  },
  {
    id: "iphone",
    name: "iPhone",
    icon: "apple",
    steps: [
      "Sign in on the web and open Setup to get your private arrival and departure links.",
      "In Apple Shortcuts, create an Arrive automation for your office. Use Get Contents of URL with your arrival link and set the method to POST.",
      "Repeat with Leave and your departure link. Set both automations to run immediately.",
    ],
    action: "Set up iPhone",
    href: "/setup",
  },
];

function Preview() {
  return (
    <figure
      className={styles.preview}
      aria-label="Example attendance calendar, office arrival and weekly hours"
    >
      <div className={styles.month}>
        <div>
          <small>Attendance</small>
          <strong>June 2026</strong>
          <div className={styles.days}>
            {Array.from("MTWTFSS", (day, i) => (
              <small key={i}>{day}</small>
            ))}
            {Array.from({ length: 30 }, (_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </div>
        </div>
        <div className={styles.feature}>
          <h3>Track days away from the office</h3>
          <p>
            Add leave or work-from-home days to the same calendar as your office
            visits.
          </p>
        </div>
      </div>
      <div className={styles.office}>
        <div>
          <small>Office · 9:02 AM</small>
          <strong>Checked in</strong>
          <svg
            viewBox="0 0 320 160"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <rect width="320" height="160" fill="var(--land)" />
            <path
              fill="var(--park)"
              d="M0 16L77 0l14 57-91 27zM240 106l80-21v75h-68z"
            />
            <path
              d="M265 -10Q236 49 336 68"
              stroke="var(--water)"
              strokeWidth="24"
              fill="none"
            />
            <g stroke="white" strokeWidth="7" transform="rotate(-14 160 80)">
              <path d="M-20 16H345M-20 63H345M-20 111H345M-20 149H345M40 -50V215M99 -50V215M186 -50V215M238 -50V215M300 -50V215" />
              <path d="M-20 160L340 -5" strokeWidth="13" />
            </g>
            <g
              stroke="white"
              strokeWidth="2"
              fill="none"
              transform="rotate(-14 160 80)"
            >
              <path d="M-20 38H345M-20 89H345M-20 131H345M70 -50V215M127 -50V215M214 -50V215M269 -50V215" />
              <path d="M-5 75Q65 82 95 129T193 167M195 -12L220 18L284 101L332 136" />
            </g>
            <circle
              cx="160"
              cy="86"
              r="58"
              fill="currentColor"
              fillOpacity=".13"
              stroke="currentColor"
              strokeOpacity=".55"
            />
            <g transform="translate(48 25) scale(.7)">
              <path
                fill="currentColor"
                d="M160 91Q137 68 137 55a23 23 0 1 1 46 0Q183 68 160 91"
              />
              <circle cx="160" cy="55" r="9" fill="white" />
            </g>
          </svg>
        </div>
        <div className={styles.feature}>
          <h3>Record visits automatically</h3>
          <p>
            Once you set up location automation, your phone can log arrivals and
            departures without a daily check-in.
          </p>
        </div>
      </div>
      <div className={styles.week}>
        <div>
          <small>Hours this week</small>
          <strong>39h 30m</strong>
          <div className={styles.bars}>
            {[8, 7, 9, 8, 7.5, 0, 0].map((hours, i) => (
              <span key={i}>
                <small>{hours || "–"}</small>
                <i style={{ height: hours * 8 + "%" }} />
                {"MTWTFSS"[i]}
              </span>
            ))}
          </div>
        </div>
        <div className={styles.feature}>
          <h3>Review your hours</h3>
          <p>
            Select a date to see when you checked in and out, and compare your
            time at work across days.
          </p>
        </div>
      </div>
    </figure>
  );
}

export default async function LandingPage() {
  const updates = await getProductUpdates();
  return (
    <div id="top" data-whim-landing="" tabIndex={-1} className={styles.top}>
      <div className={styles.home}>
        <header>
          <Brand onLandingPage />
          <nav aria-label="Main">
            <LandingAnchor className={styles.productLink} href="#product">
              Product
            </LandingAnchor>
            <LandingAnchor href="#how-it-works">How it works</LandingAnchor>
            <LandingAnchor href="#setup">Setup</LandingAnchor>
            {updates.length > 0 && (
              <LandingAnchor className={styles.updatesLink} href="#updates">
                Updates
              </LandingAnchor>
            )}
            <Link className={styles.button} href="/get-access">
              Sign in
            </Link>
          </nav>
        </header>
        <main>
          <section className={styles.hero}>
            <h1>
              <span>
                Your{" "}
                <Image
                  className={styles.pin}
                  src="/brand/hero/pin.webp?matte"
                  alt=""
                  width={80}
                  height={80}
                  unoptimized
                  loading="eager"
                />{" "}
                office visits
              </span>{" "}
              <span>
                and{" "}
                <Image
                  className={styles.clock}
                  src="/brand/hero/clock.webp?matte"
                  alt=""
                  width={80}
                  height={80}
                  unoptimized
                  loading="eager"
                />{" "}
                work hours
              </span>{" "}
              <span>
                in one{" "}
                <Image
                  className={styles.calendar}
                  src="/brand/hero/calendar.webp?matte"
                  alt=""
                  width={80}
                  height={80}
                  unoptimized
                  loading="eager"
                />{" "}
                calendar.
              </span>
            </h1>
            <div className={styles.intro}>
              <p>
                Set up your phone once. WHIM automatically records when you
                arrive at work and when you leave, without daily manual
                check-ins.
              </p>
              <div className={styles.actions}>
                {platforms.map(({ id, icon, name }) => (
                  <LandingAnchor
                    key={id}
                    className={styles.button}
                    href={`#${id}`}
                  >
                    <Image
                      className={styles.platformMark}
                      src={`/brand/platforms/${icon}.svg`}
                      alt=""
                      width={22}
                      height={22}
                      unoptimized
                    />
                    For {name}
                  </LandingAnchor>
                ))}
              </div>
            </div>
          </section>
          <section
            id="product"
            className={`${styles.section} ${styles.product}`}
            tabIndex={-1}
            aria-labelledby="product-title"
          >
            <h2 id="product-title">What WHIM can do</h2>
            <Preview />
          </section>
          <section
            id="how-it-works"
            tabIndex={-1}
            className={styles.section}
            aria-labelledby="flow-title"
          >
            <h2 id="flow-title">How it works</h2>
            <ol className={styles.flow}>
              <li>
                <h3>Choose your office</h3>
                <p>
                  On Android, pin your office and set a radius in WHIM. On
                  iPhone, choose your office in Apple Shortcuts.
                </p>
              </li>
              <li>
                <h3>Arrive and leave</h3>
                <p>
                  With automation enabled, your phone sends a check-in when it
                  detects you entering the office area and a check-out when it
                  detects you leaving.
                </p>
              </li>
              <li>
                <h3>Review your records</h3>
                <p>
                  Select a date in your calendar to review check-in and
                  check-out times. You can also mark a day as leave or work from
                  home.
                </p>
              </li>
            </ol>
          </section>
          <section
            id="setup"
            tabIndex={-1}
            aria-labelledby="setup-title"
            className={styles.section}
          >
            <h2 id="setup-title">Set it up on your phone.</h2>
            <div className={styles.paths}>
              {platforms.map(({ id, icon, name, steps, action, href }) => (
                <article
                  key={id}
                  id={id}
                  tabIndex={-1}
                  aria-labelledby={`${id}-title`}
                >
                  <h3 id={`${id}-title`}>
                    <Image
                      className={styles.platformMark}
                      src={`/brand/platforms/${icon}.svg`}
                      alt=""
                      width={32}
                      height={32}
                      unoptimized
                    />
                    {name}
                  </h3>
                  <ol>
                    {steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <a
                    className={styles.button}
                    href={href}
                    download={id === "android" || undefined}
                  >
                    {action}
                    <HugeiconsIcon icon={ArrowRight01Icon} size={18} />
                  </a>
                </article>
              ))}
            </div>
          </section>
          {updates.length > 0 && (
            <section
              id="updates"
              tabIndex={-1}
              aria-labelledby="updates-title"
              className={styles.section}
            >
              <h2 id="updates-title">What’s new</h2>
              {updates.map((update) => (
                <article
                  className={styles.update}
                  key={update.title + update.date}
                >
                  <time>{update.date}</time>
                  <div>
                    <h3>{update.title}</h3>
                    <p>{update.copy}</p>
                  </div>
                </article>
              ))}
            </section>
          )}
        </main>
        <footer>
          <span>© {new Date().getFullYear()} WHIM</span>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <a href="https://www.instagram.com/shubhforux/">@shubhforux</a>
        </footer>
      </div>
    </div>
  );
}
