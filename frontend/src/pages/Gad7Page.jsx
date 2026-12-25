import ScreeningFlow from "../components/ScreeningFlow";
import { SCREENING_DEFINITIONS } from "../config/screeningDefinitions";

export default function Gad7Page({ onScreeningComplete, onScreeningSaved }) {
  return (
    <ScreeningFlow
      definition={SCREENING_DEFINITIONS.gad7}
      onScreeningComplete={onScreeningComplete}
      onScreeningSaved={onScreeningSaved}
    />
  );
}
