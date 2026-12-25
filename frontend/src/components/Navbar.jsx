import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { HeartHandshake, Menu, X } from "lucide-react";

const NAV_ITEMS = [
  { to: "/", label: "Home", end: true },
  { to: "/mood", label: "Mood" },
  { to: "/journal", label: "Journal" },
  { to: "/breathing", label: "Breathing" },
  { to: "/phq-9", label: "PHQ-9" },
  { to: "/gad-7", label: "GAD-7" },
  { to: "/assessment", label: "Survey" },
  { to: "/chat", label: "Chat" },
  { to: "/history", label: "History" },
  { to: "/about", label: "About" },
];

export default function Navbar({ apiStatus }) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  const statusLabel =
    apiStatus === "online"
      ? "API Online"
      : apiStatus === "offline"
      ? "API Offline"
      : "Checking API";

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand" onClick={() => setMenuOpen(false)}>
          <span className="brand-icon" aria-hidden="true">
            <HeartHandshake size={20} />
          </span>
          <span>Mental Health Care</span>
        </NavLink>

        <nav className="nav-links" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-right">
          <span className={`api-pill ${apiStatus}`} role="status">
            <span className="api-pill-dot" aria-hidden="true" />
            {statusLabel}
          </span>
          <button
            type="button"
            className="mobile-menu-btn"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      <nav
        id="mobile-nav-drawer"
        className={`mobile-drawer${menuOpen ? " open" : ""}`}
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMenuOpen(false)}
            className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
          >
            {item.label}
          </NavLink>
        ))}
        <span
          className={`api-pill ${apiStatus}`}
          style={{ width: "fit-content", marginTop: "0.4rem" }}
        >
          <span className="api-pill-dot" aria-hidden="true" />
          {statusLabel}
        </span>
      </nav>
    </header>
  );
}
