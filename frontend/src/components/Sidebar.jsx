import { useEffect } from "react";
import { NavLink } from "react-router-dom";
import {
  Activity,
  BarChart2,
  BookOpen,
  Brain,
  ClipboardCheck,
  HeartHandshake,
  HeartPulse,
  History,
  LayoutDashboard,
  Menu,
  MessageCircleHeart,
  Settings,
  Smile,
  Wind,
  X,
} from "lucide-react";

const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { to: "/", label: "Dashboard", Icon: LayoutDashboard, end: true },
      { to: "/chat", label: "AI Support", Icon: MessageCircleHeart },
    ],
  },
  {
    label: "Assessments",
    items: [
      { to: "/phq-9", label: "PHQ-9 Assessment", Icon: ClipboardCheck },
      { to: "/gad-7", label: "GAD-7 Assessment", Icon: Brain },
    ],
  },
  {
    label: "Daily Wellness",
    items: [
      { to: "/mood", label: "Mood Tracker", Icon: Smile },
      { to: "/breathing", label: "Breathing Exercises", Icon: Wind },
      { to: "/journal", label: "Journal", Icon: BookOpen },
      { to: "/biometrics", label: "Biometrics", Icon: HeartPulse },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/history", label: "History & Progress", Icon: History },
      { to: "/reports", label: "Reports", Icon: BarChart2 },
    ],
  },
];

const MOBILE_BOTTOM_ITEMS = [
  { to: "/", label: "Home", Icon: LayoutDashboard, end: true },
  { to: "/chat", label: "Support", Icon: MessageCircleHeart },
  { to: "/mood", label: "Mood", Icon: Smile },
  { to: "/breathing", label: "Breathe", Icon: Wind },
];

export default function Sidebar({
  open,
  onClose,
  onOpen,
  pageTitle,
  apiStatus,
}) {
  useEffect(() => {
    if (!open) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const statusLabel =
    apiStatus === "online"
      ? "Connected"
      : apiStatus === "offline"
      ? "Offline"
      : "Connecting";

  return (
    <>
      <div
        className={`sidebar-backdrop${open ? " open" : ""}`}
        aria-hidden="true"
        onClick={onClose}
      />

      <aside className={`sidebar${open ? " open" : ""}`} aria-label="Primary sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">
            <HeartHandshake size={21} />
          </span>
          <div className="brand-text">
            <span className="brand-name">Mental Health Care</span>
            <span className="brand-tagline">Your Wellness Companion</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close navigation sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="sidebar-group-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.Icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `sidebar-link${isActive ? " active" : ""}`
                    }
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <NavLink
            to="/settings"
            onClick={onClose}
            className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}
          >
            <Settings size={18} aria-hidden="true" />
            <span>Settings</span>
          </NavLink>
        </div>
      </aside>

      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="menu-toggle-btn"
            onClick={onOpen}
            aria-label="Open navigation menu"
            aria-expanded={open}
          >
            <Menu size={19} />
          </button>
          <span className="topbar-title">{pageTitle}</span>
        </div>

        <div className="topbar-right">
          <span className={`status-dot-pill ${apiStatus}`} role="status">
            <span className="status-dot" aria-hidden="true" />
            {statusLabel}
          </span>
        </div>
      </header>

      <nav className="bottom-nav" aria-label="Quick mobile navigation">
        {MOBILE_BOTTOM_ITEMS.map((item) => {
          const Icon = item.Icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `bottom-nav-link${isActive ? " active" : ""}`
              }
            >
              <Icon size={19} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          className="bottom-nav-link"
          onClick={onOpen}
          style={{ background: "transparent", border: "none", cursor: "pointer" }}
        >
          <Activity size={19} aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
