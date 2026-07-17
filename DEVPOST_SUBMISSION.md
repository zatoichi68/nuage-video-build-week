# Devpost submission — ready-to-paste draft

## Core fields

**Project name**  
Nuage Video

**Tagline**  
Turn long YouTube videos into evidence-backed maps you can explore by timestamp.

**Track**  
Apps for Your Life

**Live demo**  
https://nuage-video.estebanriu.chatgpt.site

**Code repository**  
https://github.com/zatoichi68/nuage-video-build-week

**Codex Session ID**  
`019f6ea5-ca64-7da2-af8f-01cd2e2354f6`

**Built with**  
Codex, GPT-5.6, OpenAI API, React, TypeScript, vinext, Cloudflare Workers, OpenAI Sites, YouTube transcripts

## Inspiration

Long videos contain valuable ideas, but finding one claim again can mean scrubbing through an hour of footage. Summaries help with recall, yet they often separate conclusions from their source. We wanted a faster way to understand a video while preserving the path back to the exact passage.

## What it does

Nuage Video turns a public YouTube transcript into an interactive navigation surface. It extracts the video's strongest concepts, builds a visual word cloud, summarizes the content, and lets viewers jump to the timestamps where each concept appears.

Nuage Pro adds an evidence map powered by GPT-5.6. It identifies four to six important, verifiable claims, links each claim to a real transcript timestamp, explains what the source passage supports, and proposes open questions for further verification. Clicking a timestamp opens the embedded player at that exact moment.

## How we built it

The application runs as a TypeScript and React site on the vinext Cloudflare-compatible runtime. Server routes retrieve public YouTube transcripts and keep API credentials out of the browser. Local text processing creates fallback concepts and summaries so the product remains useful if an AI provider is unavailable.

For Pro analysis, the server uses `gpt-5.6-luna` with low reasoning effort for concept selection and summarization, while the evidence route uses the `gpt-5.6` Sol alias. That route gives GPT-5.6 timestamped transcript segments and requests structured JSON. The server does not trust timestamps blindly: every returned value must resolve to a timestamp supplied in the source transcript within a three-second tolerance, or the claim is rejected.

## How we used GPT-5.6

GPT-5.6 is central to the Pro experience rather than a decorative chatbot. Luna handles the two latency-sensitive tasks, while Sol performs the deeper evidence-grounding step:

1. It identifies the thematic axes and ranks specific concepts across them.
2. It writes a concise, non-redundant summary.
3. It builds the evidence map, grounding each claim in a timestamped source passage and identifying questions the video leaves open.

The model's large context and reasoning capabilities allow Nuage to analyze the video's structure across the transcript instead of selecting words by frequency alone.

## How we used Codex

Nuage existed before the submission period, so we used Codex to make a clearly isolated and documented Build Week extension. Starting from the pre-event baseline commit `15fcbf7`, Codex helped us:

- choose an evidence-grounding feature based on real long-video navigation pain;
- design the GPT-5.6 prompts and timestamp validation boundary;
- implement the new server route and responsive evidence-map interface;
- preserve the existing Standard and local-fallback paths;
- create tests, accessibility fixes, and deployment documentation;
- diagnose production failures from browser console evidence, verify the current OpenAI request contract, replace deprecated completion parameters, and redeploy the working fix.

The primary Codex thread and the dated commits provide a trace of the product and engineering decisions made during Build Week.

## Challenges we ran into

The hardest problem was not generating a summary; it was maintaining trustworthy links between generated claims and the source. A plausible timestamp is not enough. We constrained GPT-5.6 to timestamps present in the supplied transcript and added deterministic server validation before displaying any claim.

We also encountered a real production integration failure after deployment. All three GPT-5.6 routes returned HTTP 502 because the completion request used an outdated token-limit field for a reasoning model. We traced the browser errors, checked the current API contract, migrated to `max_completion_tokens`, adjusted reasoning budgets so structured output remained visible, tested the build, and redeployed.

## Accomplishments that we're proud of

- Every displayed evidence claim links back to a validated source timestamp.
- GPT-5.6 improves concept selection, summarization, and evidence grounding as one coherent workflow.
- The experience degrades gracefully to local analysis instead of becoming unusable.
- The Build Week work is separated from the existing product with a dated baseline, focused commits, tests, and a primary Codex Session ID.

## What we learned

Grounding is a product interaction, not only a prompting technique. Users need a visible and immediate way to inspect why a model produced a claim. We also learned that reasoning budgets and structured-output contracts must be tested on the deployed runtime, not only validated by a successful build.

## What's next

Next we would add shareable evidence collections, transcript-side search, saved study sessions, and comparison between claims made in multiple videos. We would also add evaluation fixtures that score claim coverage, timestamp accuracy, and faithfulness across a multilingual benchmark of long videos.

## Existing-project disclosure

Nuage Video existed before OpenAI Build Week with transcript retrieval, a concept cloud, timestamp navigation, and AI summaries. The GPT-5.6 Pro integration, validated evidence map, source player, Build Week documentation, production fixes, and associated tests were implemented during the submission period beginning from commit `15fcbf7`.

---

# Demo video script — target 2:35

Record in English. Use a public-captioned video that produces a clear evidence map before recording the final take.

## 0:00–0:18 — The problem

**Screen:** Nuage landing page, then paste the prepared YouTube URL.

**Voiceover:**  
“Long videos contain valuable ideas, but finding the exact source behind a summary can take longer than watching the video again. Nuage turns a YouTube transcript into an evidence-backed map you can explore by timestamp.”

## 0:18–0:42 — Core experience

**Screen:** Select Pro, unlock it, start analysis, then show the result title and concept cloud.

**Voiceover:**  
“I paste a public YouTube link and choose Pro. Nuage retrieves the transcript, identifies the video's strongest concepts, and builds this interactive cloud. Every concept remains connected to its actual occurrences.”

## 0:42–1:03 — Source navigation

**Screen:** Hover over a concept, show its quotation, click a timestamp, and let the embedded video play briefly.

**Voiceover:**  
“When I select a concept, Nuage shows where it appears and previews the surrounding quote. One click opens the embedded player at that exact moment, so the visual overview never disconnects me from the source.”

## 1:03–1:38 — GPT-5.6 evidence map

**Screen:** Scroll through the summary into the dark Evidence Map section. Click two evidence timestamps and show the open questions.

**Voiceover:**  
“GPT-5.6 powers the Pro workflow. Luna quickly selects concepts across the video's thematic structure and writes the concise summary, while Sol creates this evidence map. Each claim includes what the source passage supports and a timestamp. The server validates every generated timestamp against the transcript before the claim can appear. Sol also identifies open questions for further verification.”

## 1:38–2:12 — Codex workflow

**Screen:** Briefly show the Codex task, `HACKATHON.md`, and the Git commits after `15fcbf7`.

**Voiceover:**  
“Nuage existed before Build Week, so I used Codex to create a clearly documented extension from this dated baseline. Codex helped choose the evidence-grounding feature, design the prompts and validation boundary, implement the route and interface, add tests, and deploy it. When production returned 502 errors, I gave Codex the browser evidence. It traced the outdated completion parameter, checked the current API contract, fixed it, tested it, and redeployed the working version.”

## 2:12–2:32 — Close

**Screen:** Return to the live evidence map and click one final timestamp.

**Voiceover:**  
“Nuage makes long videos faster to understand without asking viewers to trust a detached summary. GPT-5.6 finds the structure and claims; Nuage preserves the route back to the evidence.”

## 2:32–2:35 — End card

**Screen:** Show “Nuage Video — Built with Codex and GPT-5.6” plus the live URL.

---

# Final operator checklist

- [ ] Replace the prepared-video placeholder by choosing one stable public-captioned YouTube video.
- [ ] Record at 1080p with browser zoom that keeps the Evidence Map readable.
- [ ] Keep the final edit at or below 3:00.
- [ ] Upload to YouTube as **Public**, not Unlisted.
- [ ] Confirm the video has audible English narration or include an English translation in the submission.
- [x] Publish the code repository at `https://github.com/zatoichi68/nuage-video-build-week`.
- [x] Add the MIT license before publishing.
- [ ] If private, share it with `testing@devpost.com` and `build-week-event@openai.com`.
- [ ] Paste the primary Codex Session ID into `/feedback` and the Devpost form.
- [ ] Confirm residence eligibility, especially the Quebec exclusion.
- [ ] Submit by July 21, 2026 at 5:00 PM PDT (8:00 PM in Toronto).
