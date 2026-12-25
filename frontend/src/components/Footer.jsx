import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="app-footer">
      <div className="app-footer-inner">
        <span>
          <strong>Mental Health Care</strong> — Your Personal Mental Wellness Companion.
          For personal wellness and educational reflection, not medical diagnosis.
        </span>
        <div className="app-footer-links">
          <Link to="/settings">Privacy &amp; Settings</Link>
          <Link to="/model-info">Model Info</Link>
          <Link to="/reports">Reports</Link>
        </div>
      </div>
    </footer>
  );
}
