import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <p>
          <strong>Mental Health Care</strong> — Educational wellness platform. Not a
          clinical diagnosis or substitute for professional care.
        </p>
        <div className="footer-links">
          <Link to="/assessment">Take Assessment</Link>
          <Link to="/history">Saved History</Link>
          <Link to="/about">Disclaimer &amp; Resources</Link>
        </div>
      </div>
    </footer>
  );
}
