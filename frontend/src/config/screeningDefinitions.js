/**
 * Validated public-domain PHQ-9 and GAD-7 wording synchronized with the backend
 * screening service (Kroenke et al., 2001; Spitzer et al., 2006).
 */

export const SCREENING_RESPONSE_OPTIONS = [
  { value: 0, label: "Not at all" },
  { value: 1, label: "Several days" },
  { value: 2, label: "More than half the days" },
  { value: 3, label: "Nearly every day" },
];

export const DEFAULT_SAFETY_RESOURCES = [
  {
    region: "India — Tele-MANAS / Kiran",
    contact: "14416 or 1-800-891-4416",
    details: "24/7, free, confidential national mental health helpline.",
  },
  {
    region: "US & Canada — 988 Suicide & Crisis Lifeline",
    contact: "Call or text 988",
    details: "24/7, free, confidential support.",
  },
  {
    region: "UK — NHS 111 / Samaritans",
    contact: "111 or 116 123",
    details: "24/7 confidential mental health and crisis support.",
  },
  {
    region: "International Directory",
    contact: "https://findahelpline.com/",
    details: "Find free, confidential crisis support in your country.",
  },
];

export const SCREENING_DEFINITIONS = {
  phq9: {
    type: "phq9",
    name: "PHQ-9",
    fullName: "Patient Health Questionnaire-9",
    subtitle: "Validated 9-question depression symptom screening tool.",
    timeframe:
      "Over the last 2 weeks, how often have you been bothered by any of the following problems?",
    maxScore: 27,
    hasSafetyItem: true,
    safetyQuestionIndex: 8,
    citation: "Kroenke, Spitzer & Williams (2001) — Public domain instrument.",
    questions: [
      "Little interest or pleasure in doing things",
      "Feeling down, depressed, or hopeless",
      "Trouble falling or staying asleep, or sleeping too much",
      "Feeling tired or having little energy",
      "Poor appetite or overeating",
      "Feeling bad about yourself — or that you are a failure or have let yourself or your family down",
      "Trouble concentrating on things, such as reading the newspaper or watching television",
      "Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual",
      "Thoughts that you would be better off dead or of hurting yourself in some way",
    ],
    severityBands: [
      { min: 0, max: 4, label: "Minimal depression" },
      { min: 5, max: 9, label: "Mild depression" },
      { min: 10, max: 14, label: "Moderate depression" },
      { min: 15, max: 19, label: "Moderately severe depression" },
      { min: 20, max: 27, label: "Severe depression" },
    ],
  },
  gad7: {
    type: "gad7",
    name: "GAD-7",
    fullName: "Generalized Anxiety Disorder-7",
    subtitle: "Validated 7-question anxiety symptom screening tool.",
    timeframe:
      "Over the last 2 weeks, how often have you been bothered by the following problems?",
    maxScore: 21,
    hasSafetyItem: false,
    safetyQuestionIndex: -1,
    citation: "Spitzer, Kroenke, Williams & Löwe (2006) — Public domain instrument.",
    questions: [
      "Feeling nervous, anxious or on edge",
      "Not being able to stop or control worrying",
      "Worrying too much about different things",
      "Trouble relaxing",
      "Being so restless that it is hard to sit still",
      "Becoming easily annoyed or irritable",
      "Feeling afraid as if something awful might happen",
    ],
    severityBands: [
      { min: 0, max: 4, label: "Minimal anxiety" },
      { min: 5, max: 9, label: "Mild anxiety" },
      { min: 10, max: 14, label: "Moderate anxiety" },
      { min: 15, max: 21, label: "Severe anxiety" },
    ],
  },
};
