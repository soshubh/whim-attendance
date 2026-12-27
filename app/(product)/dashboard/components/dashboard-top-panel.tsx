import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Logout03Icon, Settings02Icon } from "@hugeicons/core-free-icons";

type DashboardTopPanelProps = {
  firstName: string;
  localDateTime: string;
  identityName: string;
  email: string | null;
  userInitial: string;
  activePanel: "settings" | "activity" | null;
  onToggleSettings: () => void;
};

export function DashboardTopPanel({
  firstName,
  localDateTime,
  identityName,
  email,
  userInitial,
  activePanel,
  onToggleSettings,
}: DashboardTopPanelProps) {
  return (
    <section
      className="app-dashboard-identity-panel"
    >
      <div className="app-dashboard-identity-main">
        <div className="app-dashboard-identity-copy">
          <h1 className="app-dashboard-identity-title">{`Welcome, ${firstName}.`}</h1>
          <p className="app-dashboard-identity-meta">
            {localDateTime || "Local date and time"}
          </p>
        </div>

        <div className="app-dashboard-identity-actions">
          <button
            type="button"
            className="app-dashboard-settings-trigger"
            aria-label="Calendar settings"
            title="Calendar settings"
            aria-pressed={activePanel === "settings"}
            onClick={onToggleSettings}
          >
            <HugeiconsIcon
              icon={activePanel === "settings" ? Cancel01Icon : Settings02Icon}
              strokeWidth={2}
              className="size-5"
            />
          </button>
          <div className="app-dashboard-profile-menu">
            <button
              type="button"
              className="app-dashboard-profile-badge"
              aria-label="User profile"
              title="User profile"
            >
              {userInitial}
            </button>
            <div className="app-dashboard-profile-popover">
              <div className="app-dashboard-profile-popover-copy">
                <strong>{identityName}</strong>
                <span>{email ?? "No email available"}</span>
              </div>
              <a className="app-dashboard-profile-popover-action" href="/logout">
                <HugeiconsIcon icon={Logout03Icon} strokeWidth={2} className="size-4" />
                Log out
              </a>
            </div>
          </div>
        </div>
      </div>

    </section>
  );
}
