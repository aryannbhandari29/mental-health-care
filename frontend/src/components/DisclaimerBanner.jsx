import { Info } from "lucide-react";

export default function DisclaimerBanner({
  title = "Informational Estimate — Not a Clinical Diagnosis",
  children,
}) {
  return (
    <div className="alert alert-warm" role="note">
      <Info size={19} aria-hidden="true" />
      <div className="alert-content">
        <span className="alert-title">{title}</span>
        <div>
          {children ||
            "Results are generated from historical workplace survey patterns (OSMI 2014) for educational purposes only. If you are experiencing distress or need support, please reach out to a qualified healthcare professional or crisis helpline."}
        </div>
      </div>
    </div>
  );
}
