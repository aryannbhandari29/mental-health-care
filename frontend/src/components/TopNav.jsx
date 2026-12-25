import { NavLink } from "react-router-dom";
import {
  BarChart2,
  BookOpen,
  Brain,
  Briefcase,
  ClipboardCheck,
  HeartHandshake,
  HeartPulse,
  History,
  LayoutDashboard,
  MessageCircleHeart,
  Settings,
  Smile,
  Wind,
} from "lucide-react";

const PRIMARY_TABS = [
  { to: "/", label: "Dashboard", Icon: LayoutDashboard, end: true },
  { to: "/chat", label: "AI Support", Icon: MessageCircleHeart },
  { to: "/phq-9", label: "PHQ-9", Icon: ClipboardCheck },
  { to: "/gad-7", label: "GAD-7", Icon: Brain },
  { to: "/mood", label: "Mood", Icon: Smile },
  { to: "/breathing", label: "Breathing", Icon: Wind },
  { to: "/journal", label: "Journal", Icon: BookOpen },
  { to: "/history", label: "History", Icon: History },
  { to: "/reports", label: "Reports", Icon: BarChart2 },
];

const SECONDARY_LINKS = [
  { to: "/assessment", label: "Workplace Survey", Icon: Briefcase },
  { to: "/biometrics", label: "Biometrics", Icon: HeartPulse },
  { to: "/settings", label: "Settings", Icon: Settings },
];

export default function TopNav({ apiStatus }) {
  const statusLabel =
    apiStatus === "online"
      ? "Connected"
      : apiStatus === "offline"
      ? "Offline"
      : "Connecting";

  return (
    <header className="app-header">
      <div className="utility-bar">
        <nav className="utility-links" aria-label="Additional sections">
          {SECONDARY_LINKS.map((item) => {
            const Icon = item.Icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `utility-pill${isActive ? " active" : ""}`
                }
              >
                <Icon size={14} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <span className={`status-pill ${apiStatus}`} role="status">
          <span className="status-dot" aria-hidden="true" />
          {statusLabel}
        </span>
      </div>

      <div className="hero-header">
        <div className="hero-brand-row">
          <span className="hero-brand-icon" aria-hidden="true">
            <HeartHandshake size={24} />
          </span>
          <h1>Mental Health Care</h1>
        </div>
        <p>Your Personal Mental Wellness Companion</p>
      </div>

      <nav className="nav-tabs" aria-label="Main navigation">
        {PRIMARY_TABS.map((item) => {
          const Icon = item.Icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-tab${isActive ? " active" : ""}`}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </header>
  );
}
