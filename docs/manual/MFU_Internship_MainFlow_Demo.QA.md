# QA/QC — MFU Internship Main Flow Demo

Files: `MFU_Internship_MainFlow_Demo.mp4`, `MFU_Internship_MainFlow_Demo.th.srt` (2026-11-18)

## Specification

| Item            | Result                                                                 |
| --------------- | ---------------------------------------------------------------------- |
| Video           | H.264, 1920×1080, 30 fps, ~0.9 Mbps                                    |
| Audio           | AAC 48 kHz, ~183 kbps, Thai male narration (Gemini TTS voice `Charon`) |
| Duration / size | 2:33.5 / 21.0 MB                                                       |
| Subtitles       | Thai, burned in (Leelawadee UI) + separate `.th.srt`, 52 cues          |
| Decode check    | `ffmpeg -f null` decodes with no errors                                |
| Loudness        | −16.3 LUFS integrated, sample peak −0.84 dBFS, 0 near-clip samples     |
| Clicks/pops     | 0 (detector found 8 in the previous cut, all at scene changes)         |
| Silence         | no gap of 2 s or longer (silencedetect −45 dB)                         |

## Content (11 scenes, no login page, no outro)

1. Intro: animated 5-step flow card
2. Dashboard: stats, search, filters
3. Step 1: form builder (general / school-specific / suggestion sections)
4. Step 1: Live Simulator (switching to the IT school view), versioned save/publish
5. Step 2: Excel import with preview; one row with a bad email is rejected
6. Step 3: evaluation cycle and readiness check
7. Step 3: bulk dispatch to 3 students, success summary
8. Step 4: the real invitation email (PIN highlighted), evaluator link, scoring, draft, submit
9. Tracking: Submitted tab, then Sent tab with the resend button
10. Step 5: Document Studio, then the real Certificate/Transcript PDFs with auto-filled fields highlighted
11. Student downloads the PDFs; staff Excel export; Audit Log

## Checks performed

- Narration: every scene's WAV was transcribed with Gemini and compared with the script. The first pass found an English style prompt read aloud (3 scenes), extra words (2) and long silences (1). The style prompt was removed, the audio re-synthesized and the silence trimmed. The second pass matched the script with no notes.
- Visual: keyframes from every scene were reviewed (subtitles render Thai correctly, highlight boxes sit on the right fields, no blank frames or stuck dialogs).
- Viewer review (Gemini watching the 720p copy): PASS — clarity 9, concision 9, follow-ability 8, A/V quality 10. Its one suggestion (show where the PIN is used) was added as a highlighted PIN callout in the email scene. A later run on the lite model reported a subtitle typo, misheard audio at 01:55 and a pie chart. All three were checked against the SRT, a re-transcription and the frames, and none is real.
- Recording ran with 0 page/console errors and no HTTP 5xx.

## Fix 2026-11-18: clicks at scene changes

Gemini 3.8 TTS returns a complete RIFF/WAV with a trailing C2PA provenance chunk (`jumb`/`c2pa`, 7,708 bytes), not raw PCM. The narration script wrapped it in a second WAV header, so the inner header played as a click at the start of each line, and the metadata played as ~160 ms of full-scale noise at the end of each line, right at every scene change. Fixed by extracting only the `data` chunk (`video/wavfix.mjs`, used by `tts.mjs`, existing files repaired by `repair.mjs`). Each line now also gets linear gain to −16 LUFS with a 30 ms fade-in and 120 ms fade-out (instead of per-line dynamic loudnorm), and the mix goes through a −1 dB limiter with auto-level off.
Verification: `video/clicks2.mjs` finds 8 clicks in the old cut and 0 in the new cut. All 11 lines were transcribed again: complete sentences, no notes.

## Known limitations

- The narration comes from three Gemini TTS models (free-tier daily quota): 3.8-flash (scenes 1–4), 3.8-flash-lite (5–8, 12) and 3.1-flash (10–11), all with the same `Charon` voice. Small timbre differences are possible.
- The demo data is fictional and runs on an isolated local stack. The invitation email shows "ช่วงวันที่ฝึกงาน: -" because the import template has no internship-period column.
