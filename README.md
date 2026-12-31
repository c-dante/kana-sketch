# Kana Sketch

Learn to write hiragana and katakana by drawing them. Each character is introduced with its sound and an animated stroke
guide, traced, then written from memory, and then folded into spaced-repetition review.

## Setup

```sh
pnpm install
pnpm strokes
```

The repository doesn't include stroke data. `pnpm strokes` downloads the 71 hiragana and 71 katakana (46 each, plus 25 with diacritics) from a pinned
[KanjiVG](https://kanjivg.tagaini.net) release and writes `src/data/strokes.json`, which git ignores. You only
need to run it once. `dev`, `check` and `build` stop with a reminder if the file is missing.

### Using your own stroke data

| Command | Source |
| --- | --- |
| `pnpm strokes` | KanjiVG, downloaded from the pinned release |
| `pnpm strokes <dir>` | A folder of KanjiVG-style SVGs named by codepoint, e.g. `03042.svg` for あ. Stroke paths need ids ending `-s1`, `-s2`, … |
| `pnpm strokes <file.json>` | A ready-made file: `{"あ": ["<path d>", …], …}`, with strokes in drawing order, on a 109×109 grid |

Every kana in `src/data/hiragana.json` and `src/data/katakana.json` needs at least one stroke. If any are missing, the command names them and
leaves the existing file unchanged. Paths may use the M, L, H, V, C and S commands.

## Phrase data

Phrases live in `src/data/phrases.json`. Each part is `[kana, romaji, kind, accent]`, where accent is the mora after
which the pitch drops, one number per romaji word (`"0"` for none, `"2 4"` for two words). Particles and です may leave
it out. Accents come from [Kanjium](https://github.com/mifunetoshiro/kanjium) (`data/source_files/raw/accents.txt`,
CC BY-SA 4.0); polite verb forms drop after ま (わかりま＼せん). Each phrase lists one or more `categories` from
`CATEGORIES` in `src/quiz/phrases.ts`. An optional `also` lists other answers, in kana, that Translate accepts as right.

Swap a word, on the dev server only for now, needs no data of its own: phrases that match except for the noun they start with become a drill once a
category has three of them (`src/quiz/translate.ts`).

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server on all interfaces (`http://cachy-box.local:5173`) with the example-saving endpoint |
| `pnpm check` | Typecheck and run the tests |
| `pnpm build` | Production build into `dist/` (relative paths, so it works from any sub-path) |
| `pnpm preview` | Serve the production build locally |

## Tuning the stroke grader

Graders are interchangeable. Each one lives in `src/stroke/graders/` and implements the `Grader` type in
`src/stroke/grader.ts`:

- `judge` accepts or rejects a stroke and returns notes for the learner. A note can carry a circle that the pad draws
  around a spot, and notes can come with an accepted stroke too, as feedback rather than a rejection.
- `inspect` returns the grader's measurements and diagrams for the review page.

To try a new grader, add it to `GRADERS` in `src/stroke/graders/index.ts`. New learners get `DEFAULT_GRADER`, and
anyone can switch graders in Settings.

In `pnpm dev`, **Report grading** under the pad saves the drawing to `examples/`: every stroke attempt, the verdict and
grader that judged it, and the sampled reference strokes, with your message as its note. Open `/grader.html`, or
**Examples** on Home, to see every grader's
verdict, circles and checks for each attempt side by side, and label whether the stroke should be accepted. The list
shows how many labels each grader agrees with.

Every labelled attempt becomes a test in `src/stroke/examples.test.ts` for the default grader: `pnpm check` fails if
it stops agreeing with a label. Attempts it's known to get wrong are listed in `KNOWN_MISSES` there; when a change
fixes one, its test fails with a reminder to remove it from the list.

Neither the endpoint nor `grader.html` is part of the production build.

### Look-alike kana

Strokes can each pass and still add up to another kana, like コ when マ was asked for. When the last base stroke is
accepted, `withLookAlikeCheck` in `src/stroke/lookalikes.ts` compares the whole drawing with every kana of the same
script and stroke count, and rejects it if another fits much better (`LOOK_ALIKE_LIMITS.gapRatio`) and its strokes are
shaped about as well or better (`shapeRatio`), so a narrow ら isn't called う. `pnpm check` draws
every kana's guide as every other kana and fails if any pair passes.

### Stroke order

Wrong stroke order is corrected the way a teacher watching would: stop at once, show the right stroke, carry on. It
doesn't count toward failing a review (`failingMistakes` in `src/stats/stats.ts`), but Stats still records it as an
order mistake.

- A stroke that matches a later one, like the long stroke of サ drawn second, is wiped as soon as it's drawn.
- Two strokes drawn the wrong way round are caught when the second one shows it, since a lone bar of ヲ fits stroke 1
  or 2. `withOrderCheck` in `src/stroke/order.ts` checks whether this stroke and the previous one each pass in the
  other's place; if so, both are wiped. Only neighbouring strokes are checked.
- After either, the pad animates the stroke to draw next and keeps it as an orange hint until it's drawn.

Other options we considered, in case feedback asks to revisit:

- **Accept out-of-order strokes, note the order at the end.** Match every drawn stroke to its best guide stroke and
  grade the drawing in that order. Least interrupting, but it lets wrong order through, and the grader input and saved
  examples would have to record which guide stroke each attempt matched.
- **Fail the first stroke when it also looks like a later one.** Can't tell for strokes that look alike, like the bars
  of ヲ, without using where the stroke sits on the guide, which only means something in trace mode.
- **Count order mistakes toward failing a review, as before.** Strict, and one slip could fail an otherwise good card.

## Feedback

**Send feedback**, the 📣 beside the title on Home, posts `{ session, message, kind, diagnostics?, drawing? }` to
`/feedback`, the contract in `src/feedback.ts`. `session` is a random id kept for the browser tab, so the Worker can cap
how much one session sends; it isn't tied to the learner or their IP. **Report grading** under the drawing pad opens the same form with the pad's drawing
attached, in the shape of a saved example. Production builds send it to the URL in `VITE_FEEDBACK_URL`, set in the
deploy workflow; a build without it hides both links.

Under `pnpm dev`, the dev server stands in for the backend, so the Worker isn't needed: it checks each report the same
way, saves it as a JSON file in `feedback/`, which git ignores, and adds any drawing to `examples/` with the message as
its note, ready to label in `/grader.html`.

`pnpm feedback` reads the Worker's KV through wrangler in the private `kana-sketch-feedback/` checkout:

- `pnpm feedback list` lists reports, newest first, marking those already saved locally.
- `pnpm feedback show <key>` prints one report.
- `pnpm feedback pull` saves every new report to `feedback/`, adds reported drawings to `examples/`, then deletes the
  saved reports from KV. Reports that arrive meanwhile stay for the next pull.

Add `--local` to any of them to use the Worker running on your machine instead of the deployed one.

To try the real flow locally, without the dev server's stand-in:

1. In `kana-sketch-feedback/`, `cp .dev.vars.example .dev.vars` once, then `npm run dev` (port 8787).
2. Here, `pnpm preview:feedback` builds the app to post feedback to its own origin and serves it at port 5173, the dev
   server's port, so stop `pnpm dev` first. The preview server forwards `/feedback` to the Worker, so it works from
   `cachy-box.local` or a phone too.
3. Send feedback or Report grading from there, then `pnpm feedback list --local` and `pnpm feedback pull --local`.

## Releasing

Bump `version` in `package.json` and add a matching entry at the top of [`CHANGELOG.md`](CHANGELOG.md), written for
learners. `pnpm check` fails if the two don't match. Every pull request must do this: CI runs `pnpm release-check`,
which fails unless the version is newer than on the base branch. The app shows its version and build commit on the
home screen, and on the first load after an update it pops up the new features the learner hasn't seen yet. Only
feature releases (`X.Y.0`) pop up. Put fixes and adjustments, and everything in a patch release, under a `### Details`
heading; they show only on the changelog screen.

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml`: install, `pnpm strokes`, `pnpm check`, `pnpm build`, then publish
`dist/` to GitHub Pages. In the repository settings, set **Pages → Source** to **GitHub Actions** once.

## AI disclaimer

Much of this code was written with [Claude Code](https://claude.com/claude-code), an AI coding assistant,
working under the author's direction. The author chose the design and reviewed the app as it was built, but not
every line was written by hand. Read the code before you reuse it, and report anything that looks wrong.

The stroke-matching feedback is a heuristic, not a teacher. It can accept a stroke that is wrong or reject one
that is fine. Trust a reference chart over it.

## Licence

The code is under the [Kana Sketch License](LICENSE), which is the MIT licence with conditions added. You may not
use the code to train, fine-tune or otherwise develop AI models, or put it in datasets made for that, without
written permission. Using AI coding tools to read or change the code for your own use is fine. Copies and
derived works must carry the same conditions.

Because of the training restriction, this is not an OSI-approved open source licence.

## Credits

The default stroke data is [KanjiVG](https://kanjivg.tagaini.net) by Ulrich Apel, licensed
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). This repository doesn't include it, but a
site built with it does, because the strokes are bundled into the app. That bundled data stays under
CC BY-SA 3.0, which is why the app credits KanjiVG. The Kana Sketch License doesn't apply to it.
