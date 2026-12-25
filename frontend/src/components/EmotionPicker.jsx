import { EMOTION_OPTIONS } from "../config/wellnessConfig";

export default function EmotionPicker({ selected = [], onChange, labelId }) {
  function toggleEmotion(emotionId) {
    if (selected.includes(emotionId)) {
      onChange(selected.filter((item) => item !== emotionId));
    } else {
      onChange([...selected, emotionId]);
    }
  }

  return (
    <div className="option-grid" role="group" aria-labelledby={labelId}>
      {EMOTION_OPTIONS.map((item) => {
        const isSelected = selected.includes(item.id);
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={isSelected}
            className={`emotion-chip group-${item.group}${isSelected ? " selected" : ""}`}
            onClick={() => toggleEmotion(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
