import { Suspense, lazy, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Footer from "./components/Footer";
import { PageSkeleton } from "./components/SkeletonCard";
import { checkHealth } from "./services/api";

const HomePage = lazy(() => import("./pages/HomePage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const Phq9Page = lazy(() => import("./pages/Phq9Page"));
const Gad7Page = lazy(() => import("./pages/Gad7Page"));
const MoodPage = lazy(() => import("./pages/MoodPage"));
const BreathingPage = lazy(() => import("./pages/BreathingPage"));
const JournalPage = lazy(() => import("./pages/JournalPage"));
const BiometricsPage = lazy(() => import("./pages/BiometricsPage"));
const HistoryPage = lazy(() => import("./pages/HistoryPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const AssessmentPage = lazy(() => import("./pages/AssessmentPage"));
const ResultsPage = lazy(() => import("./pages/ResultsPage"));
const ModelInfoPage = lazy(() => import("./pages/ModelInfoPage"));

const ROUTE_TITLES = {
  "/": "Dashboard",
  "/chat": "AI Support",
  "/phq-9": "PHQ-9 Assessment",
  "/gad-7": "GAD-7 Assessment",
  "/mood": "Mood Tracker",
  "/breathing": "Breathing Exercises",
  "/journal": "Journal",
  "/biometrics": "Biometrics",
  "/history": "History & Progress",
  "/reports": "Reports",
  "/settings": "Settings & Privacy",
  "/assessment": "Workplace Wellness Survey",
  "/results": "Survey Results",
  "/model-info": "Model Information",
  "/about": "Model Information",
};

export default function App() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState("checking");
  const [latestResult, setLatestResult] = useState(null);
  const [latestScreenings, setLatestScreenings] = useState({
    phq9: null,
    gad7: null,
  });

  useEffect(() => {
    let active = true;
    checkHealth()
      .then(() => {
        if (!active) return;
        setApiStatus("online");
      })
      .catch(() => {
        if (!active) return;
        setApiStatus("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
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

  const pageTitle = ROUTE_TITLES[location.pathname] || "Mental Health Care";

  return (
    <div className="app-layout">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar
        open={sidebarOpen}
        onOpen={() => setSidebarOpen(true)}
        onClose={() => setSidebarOpen(false)}
        pageTitle={pageTitle}
        apiStatus={apiStatus}
      />

      <div className="app-body">
        <main id="main-content" className="app-main" tabIndex={-1}>
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route
                path="/"
                element={
                  <HomePage
                    latestResult={latestResult}
                    latestScreenings={latestScreenings}
                  />
                }
              />
              <Route path="/chat" element={<ChatPage />} />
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
              <Route path="/mood" element={<MoodPage />} />
              <Route path="/breathing" element={<BreathingPage />} />
              <Route path="/journal" element={<JournalPage />} />
              <Route path="/biometrics" element={<BiometricsPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route
                path="/assessment"
                element={
                  <AssessmentPage onPredictionComplete={handlePredictionComplete} />
                }
              />
              <Route
                path="/results"
                element={
                  <ResultsPage
                    latestResult={latestResult}
                    onRecordSaved={handleRecordSaved}
                  />
                }
              />
              <Route path="/model-info" element={<ModelInfoPage />} />
              <Route path="/about" element={<ModelInfoPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>
    </div>
  );
}
