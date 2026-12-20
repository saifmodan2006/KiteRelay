# Demo and submission kit

## Video

**YouTube title** — KiteRelay | Saving a specialist slot during Uttarayan | AWS Winter Hacks 2026

**Description** — Two injured birds, two volunteers and one specialist slot in a simulated Ahmedabad rescue desk. Watch the dispatch comparison, offline retry after a committed write, a live Boto3 read from DynamoDB Local and a verified handover. Built by Saif Modan for AWS × WeMakeDevs Winter Hacks. Synthetic scenarios only. Code and methodology at https://github.com/saifmodan2006/KiteRelay. OpenAI Codex assisted with research, design, engineering, verification and recording. OpenAI ImageGen created the landing illustration.

The [timed narration](../demo.srt) is a word-for-word script for the recorded browser sequence. The local MP4 contains burned-in captions and no audio. If recording voice, read the cues at their marked times and keep the final export under three minutes.

| Time | What the viewer sees |
|---|---|
| 0–21 s | Uttarayan context, Garden bottleneck, River reroute |
| 21–27 s | Both algorithms tie after adding a Garden slot |
| 27–45 s | Report, real response interruption, IndexedDB pending state and replay |
| 45–58 s | Duplicate factors, human merge and dispatch recommendation |
| 58–65 s | Manual route preview and the affected raptor |
| 65–79 s | Held resource and live Boto3 storage read showing revision, counts and table |
| 79–92 s | Simulated acceptance, transit, code verification and activity |
| 92–106 s | Benchmark trade-offs and real-world limits |

### Re-record

With the README environment active, DynamoDB running, Chromium installed, FFmpeg with libass available, and the production build ready, run the following. The capture uses an isolated test table and real browser interactions. Its network fault uses route.fetch followed by route.abort after success. The script writes a new subtitle file and footage. Preserve previous takes elsewhere before running.

~~~bash
npx playwright test -c capture.config.ts
ffmpeg -i demo.webm -vf "pad=1440:1100:0:0:color=0x20263A,subtitles=demo.srt:force_style='FontName=Arial,FontSize=9,Outline=0,Shadow=0,MarginV=7'" -c:v libx264 -crf 20 -preset veryfast -pix_fmt yuv420p -movflags +faststart KiteRelay-Festival.mp4
~~~

## Submission text

During Gujarat’s winter kite festival, rescuers can face several calls at once. What happens when the nearest centre is also the only one equipped for another bird? KiteRelay is a synthetic Ahmedabad dispatch desk that finds the most feasible rescues before minimizing route distance. Citizens report in three languages. Coordinators review duplicates, volunteers accept assignments and centres verify handovers.

Boto3 transactions in DynamoDB Local bind each board revision to a durable request receipt. A dropped reply can be retried without duplicating the report. The FastAPI service includes a Lambda adapter and SAM infrastructure for a future IAM-protected API. The demo runs locally. In 1,200 seeded comparisons, KiteRelay assigned 74 additional cases and tied on 1,127 scenarios. These are simulations, with no live partner or medical claims. OpenAI Codex assisted with research, implementation, design, testing, documentation and demo capture. Impeccable and UI/UX Pro Max informed interface review. OpenAI ImageGen created the landing illustration.

## Before submission

[Event](https://www.wemakedevs.org/aws/winter) and [rules](https://www.wemakedevs.org/aws/rules) checked December 20, 2026. The official development window runs from December 17 at 08:00 IST to the end of December 20 at midnight IST. Stop development and submit before the cutoff. Judging covers idea and impact, AWS use, design and usability, execution and the recorded demo. Local AWS tools qualify. Only recorded features are visible to judges.

- Confirm age 18+, enrollment at an Indian university, tour registration, Winter check-in, individual accounts and mandatory AWS Builder Center student verification. Teams have one to four members with one entry per team and one team per person. Confirm organizer exclusions. The event permits general verification before or after submission. The separate fast-track rules specify verified status before entering and 2027 or 2028 graduation. Contact organizers for any eligibility ambiguity.
- Upload the MP4 to YouTube as public or unlisted. Check playback signed out. Submit the public repository, YouTube URL and writeup with disclosure through the official form. Save the confirmation. No check-in, student verification, upload or entry is implied by the repository.

## Interview rehearsal

**Why can greedy fail?** Garden can take either bird but River cannot take a raptor. A local distance gain can lose an entire assignment. On a busy day the optimizer still cannot invent capacity.

**Why does a flow unit correspond to one legal assignment?** Unit volunteer and split-incident capacities prevent reuse. Centre exits encode free slots. Legal arcs encode category and freshness. Reverse arcs recover earlier allocations. Explain the proof and complexity in [engineering](engineering.md).

**Two desks click at once. What happens?** Both read revision r. The first transaction moves it to r+1. The second fails its condition and sees either its existing receipt or a refresh conflict. No check-then-write gap can produce a second hold.

**What if the write succeeded but the phone timed out?** The original payload and UUID remain in IndexedDB. The matching receipt returns the same reference. This is an idempotent effect with at-least-once delivery attempts. Device eviction remains a risk.

**Why one board?** Simple serializable updates and a bounded demonstration. Generalize by conditionally updating case, volunteer, centre and receipt rows together, streaming immutable events separately, with spatial and temporal planning windows.

**What would change in the field?** Authenticate every role, restrict citizen reads, test localization with users, model urgency and travel time using validated sources, add human escalation and evaluate outcomes independently. The benchmark measures feasible assignments, never survival.
