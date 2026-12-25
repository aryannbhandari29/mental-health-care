import { Suspense, lazy, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import { PageSkeleton } from "./components/SkeletonCard";
import { checkHealth } from "./services/api";

// Route-level code splitting for faster initial load
const HomePage = lazy(() => import("./pages/HomePage"));
const AssessmentPage = lazy(() => import("./pages/AssessmentPage"));
const ResultsPage = lazy(() => import("./pages/ResultsPage"));
const HistoryPage = lazy(() => import("./pages/HistoryPage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const Phq9Page = lazy(() => import("./pages/Phq9Page"));
const Gad7Page = lazy(() => import("./pages/Gad7Page"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const MoodPage = lazy(() => import("./pages/MoodPage"));
const JournalPage = lazy(() => import("./pages/JournalPage"));
const BreathingPage = lazy(() => import("./pages/BreathingPage"));

export default function App() {
  const location = useLocation();
  const [apiStatus, setApiStatus] = useState("checking");
  const [apiInfo, setApiInfo] = useState(null);
  const [latestResult, setLatestResult] = useState(null);
  const [latestScreenings, setLatestScreenings] = useState({
    phq9: null,
    gad7: null,
  });

  useEffect(() => {
    let active = true;
    checkHealth()
      .then((data) => {
        if (!active) return;
        setApiStatus("online");
        setApiInfo(data);
      })
      .catch(() => {
        if (!active) return;
        setApiStatus("offline");
        setApiInfo(null);
      });
    return () => {
      active = false;
    };
  }, []);

  // Scroll cleanly to top on route change for keyboard and mobile users
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  function handlePredictionComplete({ prediction, assessmentData }) {
    setLatestResult({
      prediction,
      assessmentData,
      savedRecord: null,
    });
  }

  function handleRecordSaved(record) {
    setLatestResult((prev) =>
      prev ? { ...prev, savedRecord: record } : prev
    );
  }

  function handleScreeningComplete({ type, result }) {
    setLatestScreenings((prev) => ({
      ...prev,
      [type]: { result, savedRecord: null },
    }));
  }

  function handleScreeningSaved({ type, record }) {
    setLatestScreenings((prev) => ({
      ...prev,
      [type]: prev[type]
        ? { ...prev[type], savedRecord: record }
        : { result: record, savedRecord: record },
    }));
  }

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Navbar apiStatus={apiStatus} />
      <main id="main-content" className="app-main" tabIndex={-1}>
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  apiStatus={apiStatus}
                  apiInfo={apiInfo}
                  latestResult={latestResult}
                  latestScreenings={latestScreenings}
                />
              }
            />
            <Route
              path="/assessment"
              element={
                <AssessmentPage onPredictionComplete={handlePredictionComplete} />
              }
            />
            <Route
              path="/phq-9"
              element={
                <Phq9Page
                  onScreeningComplete={handleScreeningComplete}
                  onScreeningSaved={handleScreeningSaved}
                />
              }
            />
            <Route
              path="/gad-7"
              element={
                <Gad7Page
                  onScreeningComplete={handleScreeningComplete}
                  onScreeningSaved={handleScreeningSaved}
                />
              }
            />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/mood" element={<MoodPage />} />
            <Route path="/journal" element={<JournalPage />} />
            <Route path="/breathing" element={<BreathingPage />} />
            <Route
              path="/results"
              element={
                <ResultsPage
                  latestResult={latestResult}
                  onRecordSaved={handleRecordSaved}
                />
              }
            />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
