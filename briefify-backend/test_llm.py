from llm_service import extract_insights

segments = [
    {"start": 0.0, "end": 2.5, "speaker": "SPEAKER_00", "text": "Hi everyone, let's start the meeting."},
    {"start": 3.0, "end": 5.5, "speaker": "SPEAKER_01", "text": "I will handle the API integration by Friday."},
    {"start": 6.0, "end": 8.0, "speaker": "SPEAKER_00", "text": "Great, thanks."}
]

print("Running extract_insights...")
insights = extract_insights(segments)
import json
print(json.dumps(insights, indent=2))
