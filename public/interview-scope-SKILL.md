---
name: interview-scope
description: >-
  Use when someone wants an "Interview Scope" or "AI lie detector" style
  breakdown of a video of a person talking, meaning a time-stamped overlay video
  or report of visible and audible cues (brows, blinks, gaze, head tilt, lip
  press, pauses, pitch, speech rate, fillers, repeats) that always ends
  "Inconclusive" and never claims anyone lied. Covers the GPT-6.3 Astra prompt
  path and a free local pipeline (ffmpeg, MediaPipe, librosa, faster-whisper).
---
# Interview Scope

Recreates the viral GPT-6.3 Astra "lie detector" demos (Dec 2026) honestly: it measures behavioural signals and shows them on the video, and the verdict is always **Inconclusive**. Face and voice cues are not evidence of lying, and the output must say so.

## Ground rules

- Never say or imply that the person lied, was "caught" or "cracked". Use "signal", "cue" or "moment", never "tell" or "lie".
- Use clips the owner has the right to use, with one main speaker on camera. Ask before running it on a private person.
- Report numbers from the measurements, not impressions. If a cue isn't visible, say "not visible" or "unclear".

## Pick a path

- **Prompt path** (ChatGPT, Codex or the API with `gpt-6.3-astra`): use `prompt.md` in this folder. Fill in [NAME], [QUESTION] and the pronoun, attach the clip, and have Astra render the video and self-check its frames. This needs an OpenAI plan or API key.
- **Local path** (no API key, no GPU, runs on the Grok Bot box): use `scope.py`, described below.

## Local path

1. **Setup** (once, about 2 minutes):
   ```bash
   cd <skill dir> && bash setup.sh
   ```
   This creates `.venv` with mediapipe, librosa, faster-whisper, opencv-python-headless, pillow and soundfile, and downloads `models/face_landmarker.task`. The Whisper `small` model downloads on the first run. ffmpeg must already be installed.
2. **Get the clip.** Use a local file, or `yt-dlp` for a public URL. For X posts, download the MP4 variant from the post's media. 30 to 90 seconds works best.
3. **Run it** (one run at a time, because parallel runs garbled Whisper output in testing):
   ```bash
   .venv/bin/python scope.py clip.mp4 --out OUTDIR --start 600 --duration 50 \
     --question "The question being answered" --pronoun he --closeups 3
   ```
   Useful flags: `--lang en` skips language detection, `--whisper-model base` is faster, `--no-video` writes the report only, and `--notes notes.json` overrides close-up text (step 5).
4. **Check the output** in OUTDIR:
   - `interview_scope.mp4`: the overlay video. Original audio plays, and close-ups play silent at 1/4 speed.
   - `report.html` and `report.json`: baseline, top moments, a table for each line of speech, every flag, and timings.
   - `frames/`: QC stills (`main_XX.png` every 10 s, `closeup_NN.png`, `final.png`).

   Look at those frames with an image reader. Check that the face brackets sit on the speaker, the tilt tag is plausible (not ±180°), subtitles match the audio, the close-up crops show the feature named, and no text overlaps.
5. **Optional: better close-up text.** Read the transcript and the close-up frames, then write `notes.json` as `{"moments":[{"title":"...","observation":"...","meaning":"..."}]}` in close-up order, and rerun with `--notes`. Keep it neutral, and give ordinary explanations.
6. **Deliver**: the MP4, report.html and two or three frames. Always restate that the verdict is Inconclusive and that these are behavioural signals, not lie detection.

## What it measures

| Signal | Source | Flag rule (relative to this speaker's own median) |
| --- | --- | --- |
| Brow raise | MediaPipe blendshapes browInnerUp, browOuterUp | > median + max(4 MAD, 0.12) for ≥ 0.13 s |
| Blinks / blink burst | eyeBlink L/R | closure > 0.5; burst = 4+ blinks in 2 s |
| Gaze shift | eyeLook* blendshapes | down < −0.4 or side > 0.45 for ≥ 0.5 s |
| Head tilt / turn | eye-line angle; transform-matrix yaw | tilt > 8° for ≥ 0.27 s; turn > 20° for ≥ 0.4 s |
| Lip press, one-sided smile | mouthPress/Roll, mouthSmile L−R | > max(4 MAD, 0.35) or > 0.25 asymmetry |
| Pitch rise | librosa pYIN, 10 ms hop | > 1.3 × median Hz for ≥ 0.2 s |
| Pause | word gaps from faster-whisper | > 0.7 s |
| Speech rate, level | words/s and RMS dBFS for each line | > 1.35× or < 0.6× the rate; 6 dB below the median |
| Fillers, repeats, restarts | word list | um/uh/you know/I mean/kind of; repeated 1–3-word runs; words ending "-" |

Flags of one kind within 1.5 s merge. Close-ups go to the moments where the most signals from different channels stack up within ±1.2 s, at least 4 s apart, with the face visible.

## Limits

- Single speaker only: there is no diarization, so an interviewer's voice is mixed into the pitch baseline.
- Small or far faces use a zoomed-crop fallback. Profile views and heavy motion still drop out, and they show as "not visible".
- Whisper often drops fillers. A short "Um, uh, I mean, you know." prompt helps, and longer prompts made it skip speech.
- Thresholds are heuristics, not validated science. Nothing here detects deception.
