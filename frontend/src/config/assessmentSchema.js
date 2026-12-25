/**
 * Assessment form schema synchronized with backend/ml_models/model_metadata.json.
 * Every feature key and option value matches the trained OSMI 2014 Random Forest model.
 */

export const ASSESSMENT_STEPS = [
  {
    id: "background",
    title: "Personal & Context",
    description:
      "Basic background details from the OSMI survey. No name, email, or identifying information is collected.",
    fields: [
      {
        name: "Age",
        label: "Age",
        type: "number",
        min: 18,
        max: 100,
        required: true,
        placeholder: "e.g. 28",
        helper: "Valid range supported by the model: 18 to 100.",
      },
      {
        name: "Gender",
        label: "Gender",
        type: "select",
        required: true,
        options: [
          { value: "female", label: "Female" },
          { value: "male", label: "Male" },
          { value: "other", label: "Non-binary / Other" },
        ],
        helper: "Grouped consistently with the trained model categories.",
      },
      {
        name: "self_employed",
        label: "Are you self-employed?",
        type: "radio",
        required: false,
        allowSkip: true,
        skipLabel: "Prefer not to say",
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
        ],
      },
      {
        name: "family_history",
        label: "Do you have a family history of mental illness?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
        ],
      },
      {
        name: "work_interfere",
        label:
          "If you have a mental health condition, do you feel that it interferes with your work?",
        type: "select",
        required: false,
        allowSkip: true,
        skipLabel: "Not applicable / Prefer not to say",
        options: [
          { value: "Never", label: "Never" },
          { value: "Rarely", label: "Rarely" },
          { value: "Sometimes", label: "Sometimes" },
          { value: "Often", label: "Often" },
        ],
      },
    ],
  },
  {
    id: "workplace",
    title: "Workplace Profile",
    description:
      "Details about your work environment and the mental health resources offered by your employer.",
    fields: [
      {
        name: "no_employees",
        label: "How many employees does your company or organization have?",
        type: "select",
        required: true,
        options: [
          { value: "1-5", label: "1–5" },
          { value: "6-25", label: "6–25" },
          { value: "26-100", label: "26–100" },
          { value: "100-500", label: "100–500" },
          { value: "500-1000", label: "500–1000" },
          { value: "More than 1000", label: "More than 1,000" },
        ],
      },
      {
        name: "remote_work",
        label: "Do you work remotely at least 50% of the time?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
        ],
      },
      {
        name: "tech_company",
        label: "Is your employer primarily a tech company or organization?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
        ],
      },
      {
        name: "benefits",
        label: "Does your employer provide mental health benefits?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
          { value: "Don't know", label: "Don't know" },
        ],
      },
      {
        name: "care_options",
        label:
          "Do you know the options for mental health care your employer provides?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
          { value: "Not sure", label: "Not sure" },
        ],
      },
      {
        name: "wellness_program",
        label:
          "Has your employer ever discussed mental health as part of an employee wellness program?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
          { value: "Don't know", label: "Don't know" },
        ],
      },
    ],
  },
  {
    id: "support",
    title: "Support & Confidentiality",
    description:
      "How accessible, confidential, and equitable mental health support feels at work.",
    fields: [
      {
        name: "seek_help",
        label:
          "Does your employer provide resources to learn more about mental health issues and how to seek help?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
          { value: "Don't know", label: "Don't know" },
        ],
      },
      {
        name: "anonymity",
        label:
          "Is your anonymity protected if you choose to take advantage of mental health or substance abuse treatment resources?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
          { value: "Don't know", label: "Don't know" },
        ],
      },
      {
        name: "leave",
        label: "How easy is it for you to take medical leave for a mental health condition?",
        type: "select",
        required: true,
        options: [
          { value: "Very easy", label: "Very easy" },
          { value: "Somewhat easy", label: "Somewhat easy" },
          { value: "Don't know", label: "Don't know" },
          { value: "Somewhat difficult", label: "Somewhat difficult" },
          { value: "Very difficult", label: "Very difficult" },
        ],
      },
      {
        name: "mental_vs_physical",
        label:
          "Do you feel that your employer takes mental health as seriously as physical health?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
          { value: "Don't know", label: "Don't know" },
        ],
      },
      {
        name: "obs_consequence",
        label:
          "Have you heard of or observed negative consequences for coworkers with mental health conditions in your workplace?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
        ],
      },
    ],
  },
  {
    id: "openness",
    title: "Openness & Perceptions",
    description:
      "Comfort level discussing mental and physical health with coworkers, supervisors, and interviewers.",
    fields: [
      {
        name: "mental_health_consequence",
        label:
          "Do you think that discussing a mental health issue with your employer would have negative consequences?",
        type: "radio",
        required: true,
        options: [
          { value: "No", label: "No" },
          { value: "Maybe", label: "Maybe" },
          { value: "Yes", label: "Yes" },
        ],
      },
      {
        name: "phys_health_consequence",
        label:
          "Do you think that discussing a physical health issue with your employer would have negative consequences?",
        type: "radio",
        required: true,
        options: [
          { value: "No", label: "No" },
          { value: "Maybe", label: "Maybe" },
          { value: "Yes", label: "Yes" },
        ],
      },
      {
        name: "coworkers",
        label: "Would you be willing to discuss a mental health issue with your coworkers?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "Some of them", label: "Some of them" },
          { value: "No", label: "No" },
        ],
      },
      {
        name: "supervisor",
        label:
          "Would you be willing to discuss a mental health issue with your direct supervisor(s)?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "Some of them", label: "Some of them" },
          { value: "No", label: "No" },
        ],
      },
      {
        name: "mental_health_interview",
        label:
          "Would you bring up a mental health issue with a potential employer in an interview?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "Maybe", label: "Maybe" },
          { value: "No", label: "No" },
        ],
      },
      {
        name: "phys_health_interview",
        label:
          "Would you bring up a physical health issue with a potential employer in an interview?",
        type: "radio",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "Maybe", label: "Maybe" },
          { value: "No", label: "No" },
        ],
      },
    ],
  },
];

export const ALL_FIELDS = ASSESSMENT_STEPS.flatMap((step) => step.fields);

export const FIELD_LABEL_MAP = Object.fromEntries(
  ALL_FIELDS.map((field) => [field.name, field.label])
);

export function createInitialFormValues() {
  const initial = {};
  for (const field of ALL_FIELDS) {
    initial[field.name] = "";
  }
  return initial;
}

export function validateStep(stepIndex, values) {
  const step = ASSESSMENT_STEPS[stepIndex];
  const errors = {};

  for (const field of step.fields) {
    const raw = values[field.name];
    if (field.type === "number") {
      if (raw === "" || raw === null || raw === undefined) {
        errors[field.name] = "Please enter your age.";
        continue;
      }
      const num = Number(raw);
      if (!Number.isFinite(num) || num < field.min || num > field.max) {
        errors[field.name] = `Enter a number between ${field.min} and ${field.max}.`;
      }
      continue;
    }

    if (field.required && (!raw || !String(raw).trim())) {
      errors[field.name] = "Please select an option to continue.";
    }
  }

  return errors;
}

export function validateAllSteps(values) {
  const errors = {};
  ASSESSMENT_STEPS.forEach((_, idx) => {
    Object.assign(errors, validateStep(idx, values));
  });
  return errors;
}

export function buildPredictionPayload(values) {
  const payload = {};
  for (const field of ALL_FIELDS) {
    const raw = values[field.name];
    if (field.type === "number") {
      payload[field.name] = Number(raw);
    } else if (!field.required && (raw === "" || raw === null || raw === undefined)) {
      payload[field.name] = null;
    } else {
      payload[field.name] = raw;
    }
  }
  return payload;
}
