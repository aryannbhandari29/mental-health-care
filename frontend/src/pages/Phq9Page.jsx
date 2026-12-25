import ScreeningFlow from "../components/ScreeningFlow";
import { SCREENING_DEFINITIONS } from "../config/screeningDefinitions";

export default function Phq9Page({ onScreeningComplete, onScreeningSaved }) {
  return (
    <ScreeningFlow
      definition={SCREENING_DEFINITIONS.phq9}
      onScreeningComplete={onScreeningComplete}
      onScreeningSaved={onScreeningSaved}
    />
  );
}
