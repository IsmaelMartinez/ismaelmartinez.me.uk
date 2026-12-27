# Content Pipeline

## Shipped: Observability Series

Designed in `docs/plans/2026-02-27-observability-series-design.md` and now live on `main` across en/es/cat (OpenTelemetry Signals, Observability with OpenTelemetry, Integrating Agentic Systems into Event-Driven Architectures, and the supporting pieces).

## In progress: AI-Assisted Open Source series

Trilingual under `src/content/articles/{en,es,cat}/`. Each article is released on its own day by setting `draft: false` and `publishedDate` in all three locales.

1. `ai-assisted-open-source-maintenance` (What Changes and What Doesn't): the why and the day-to-day how. It absorbed the old `workflow` draft in December 2026, because the two restated each other. First to be released.
2. `ai-assisted-open-source-cadences` (Cadences and Signals): several projects at different speeds. Draft, needs another pass.
3. `ai-assisted-open-source-bot-to-skill` (From Bot to Skill): the issue-triage bot that grew, was switched off, and came back as a skill. Draft, needs another pass.
4. The butler. Planned, not written. Notes below.
5. The review factory. Planned, not written, and meant to be short. Notes below.

Articles 4 and 5 can go out in either order. They share one contrast worth stating once: the "dark factory" others describe has agents write, test and ship code that nobody reads, while these two build nothing. They look after what already exists and bring decisions back to the owner. Background: [Simon Willison on StrongDM's software factory](https://simonwillison.net/2026/Feb/7/software-factory/) and [Addy Osmani on light and dark factories](https://addyosmani.com/blog/software-factories/).

### Article 4: the butler (working title)

The point: with this many tools, building them is no longer the hard part. Keeping them all up to date and in line is. [repo-butler](https://github.com/IsmaelMartinez/repo-butler) exists to answer "what is waiting on me, and what do I do about it".

Possible directions:

- **The household.** Start from the problem of too many repositories, introduce Reginald and the staff, and let the comics carry the article. The lightest and most personal version.
- **The small specialised model.** The comics are the main story. The first versions were ASCII, then pixels, then shapes drawn by code, and none looked right. A small local image model fixed it: pictures are drawn once from one portrait per character, kept as a library and reused, and code adds the words. The big model only writes the script, which is what it is good at.
- **The butler that never merges.** The trust story: it proposes and the owner decides, and an action has to be accepted unchanged several times before it can run alone.

Suggested: the household as the frame, with the comics as its middle section. The trust story could be a paragraph here or move to article 5.

Facts to use, from repo-butler's ADR-019 and factory design:

- The image model is FLUX.2 klein 4B, run through stable-diffusion.cpp on an integrated GPU with 23 GB of RAM.
- 75 figures and 11 backdrops come to 2.1 MB.
- The November 2026 sweep that prompted the factory work found 90 leftover worktrees in this site's repository alone.

Needed from Ismael: what happened with the hosted image models (which ones, what was blocked for being close to a trademark although unrelated, what they cost, an example of the over-rounded look). None of that is written down in the repositories. Also a favourite strip to show.

### Article 5: the review factory (working title)

The point: something has to review the factory itself. A different set of agents runs each day of the week, looking for architecture inconsistencies, documentation going out of date, security vulnerabilities and dependency updates. It finds things, then evaluates them.

Possible directions:

- **A week in the factory.** One short paragraph per day: what runs, and one real thing it found. Keeps the article small and concrete.
- **Finding is easy, evaluating is hard.** How many findings survive the evaluation, and what that says about trusting reviewers.
- **Who reviews the reviewer.** Built around a lesson already recorded in repo-butler: six investigators, cross-checks, a local model and a final reviewer all missed the three biggest errors in a plan, and running it found them. "Scale the gates, not the reviewers."

Suggested: a week in the factory, ending on that lesson.

Needed from Ismael: the real weekly schedule, one good catch and one false alarm, and what can be said publicly, since the review factory's repository is private and this file is not. The talks already given may hold ready-made examples.

Possible extra for either article: [delegate-local](https://github.com/IsmaelMartinez/delegate-local) measured 2,159 hand-offs of text work to a local model and found they cost more than they saved, so it was narrowed to reading large inputs and wound down. Next to the comics it makes the honest version of the local-model argument: a small model pays off when it is specialised and its output is reused, not as a cheap copy of the big one.

## Backlog: future standalone articles

Salvaged from the closed, English-only PR #40 so the ideas are not lost. Each needs the prose finishing, concrete examples, and es/cat translations before it ships:

- Vibe Coding an Allotment App — building Bonnie Wee Plot, a Next.js gardening tool for Scottish weather, by letting AI handle implementation while steering direction. A reflection on where vibe coding works and where it doesn't.

The third draft from #40, "Observability for Agentic Systems", was dropped: it is superseded by the shipped observability series above, and its worked example (the triage bot) is better served by the dedicated triage article.
