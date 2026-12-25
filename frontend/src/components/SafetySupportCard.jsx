import { HeartHandshake, PhoneCall } from "lucide-react";
import { DEFAULT_SAFETY_RESOURCES } from "../config/screeningDefinitions";

export default function SafetySupportCard({
  urgent = false,
  message,
  resources,
}) {
  const list = Array.isArray(resources) && resources.length > 0
    ? resources
    : DEFAULT_SAFETY_RESOURCES;

  return (
    <section
      className={`safety-card${urgent ? " urgent" : ""}`}
      role={urgent ? "alert" : "note"}
      aria-live={urgent ? "assertive" : "polite"}
    >
      <div className="safety-header">
        <span className={`icon-chip${urgent ? " danger" : " peach"}`} aria-hidden="true">
          {urgent ? <PhoneCall size={19} /> : <HeartHandshake size={19} />}
        </span>
        <div>
          <h3>
            {urgent
              ? "Immediate Support Is Available — You Are Not Alone"
              : "Support Is Always Available"}
          </h3>
          <p className="safety-copy">
            {message ||
              (urgent
                ? "Because you indicated thoughts of being better off dead or hurting yourself on question 9, please consider reaching out to a trusted person, healthcare professional, or free confidential crisis line right now. An automated score alone cannot determine immediate safety."
                : "An automated screening score alone cannot determine immediate safety. If you ever feel overwhelmed, unsafe, or have thoughts of self-harm, please connect with a trusted person or free confidential helpline.")}
          </p>
        </div>
      </div>

      <div className="safety-resources">
        {list.map((item) => {
          const isUrl = item.contact.startsWith("http");
          return (
            <div key={item.region} className="safety-resource-item">
              <strong>{item.region}</strong>
              {isUrl ? (
                <a href={item.contact} target="_blank" rel="noopener noreferrer">
                  {item.contact.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </a>
              ) : (
                <span className="safety-contact">{item.contact}</span>
              )}
              <span className="safety-details">{item.details}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
