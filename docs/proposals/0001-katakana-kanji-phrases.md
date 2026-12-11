# Proposal 0001: Katakana, kanji and phrase-based learning

- **Status:** Proposed
- **Date:** 2026-12-07
- **Scope:** Grow Kana Sketch from the 46 basic hiragana to katakana, kanji, vocabulary and travel phrases

## Summary

Kana Sketch should grow into katakana, kanji, vocabulary and phrases by teaching each new character inside the
words that use it. Writing from memory stays the core exercise.

The work runs in five phases:

1. **Foundations:** generalise the data model and transfer code so items aren't limited to the 46 hiragana.
2. **Katakana**, taught through loanwords.
3. **Vocabulary**, built from characters the learner already knows.
4. **Kanji**, introduced through the words that use them.
5. **Travel phrases**, grouped by situation: konbini, restaurants, getting around and more.

Phase 1 changes nothing a learner can see, but every later phase depends on it. Phase 5 can start right after
Phase 3, because phrases show the reading of any kanji the learner hasn't learned yet.

## Motivation

- **Words are remembered better than isolated symbols.** A learner who has written コーヒー has a reason to
  remember コ and ヒ, and something to use them for.
- **Travel is a common goal.** Many learners want to manage a konbini, a restaurant or a train station before they
  want to read a newspaper. Phrase categories let them practise exactly what they'll need for a trip.
- **The core loop already generalises.** Sound, stroke guide, trace, write from memory and spaced repetition work
  for any character. Most of the work is in the data and the code around it.

## Where the app is today

Version 0.2.0. The learning loop and the scheduler would work for any character. The Leitner boxes come back after
10 minutes, then 1, 2, 4 and 7 days. A miss drops a card one box and loops through tracing and then writing from
memory until it comes out right, and only the first attempt in a session moves the card. Practice mixes in
well-known characters, and Review all sweeps the whole deck weekly.

Almost everything around that loop assumes the 46 basic hiragana, a single character per item, and a sound that can
be written in romaji.

| Area | Today | What assumes hiragana |
| --- | --- | --- |
| Character list | `src/data/gojuon.json`, 46 `[char, romaji]` pairs | No dakuten (が), handakuten (ぱ), small kana (ゃ ゅ ょ っ) or long-vowel mark (ー). Real words need all of them. |
| Lookup | `kanaFor()` and `LESSON_ORDER` in `src/data/kana.ts` | Throws on anything that isn't one of the 46 hiragana. |
| Stroke data | `scripts/strokes.mjs` downloads one KanjiVG SVG per character | Builds only the gojūon list. KanjiVG itself also covers katakana and kanji. |
| Stroke grader | `src/stroke/grade.ts`, tuned on saved hiragana attempts | The tolerances have only ever been tested on kana. Kanji have far more strokes, some only a few units long. |
| Scheduler | Leitner deck keyed by character string (`src/srs/leitner.ts`) | Nothing. Any string key works. |
| Stats | Per-character drawing and review counts (`src/stats/stats.ts`) | Nothing for single characters. Words would need their own kind of record. |
| Flashcards | `pickChoices()` with a hand-made confusable list (`src/quiz/choices.ts`) | The lookalike groups are hiragana only, and the function throws on other characters. |
| Transfer code | Version 1: one fixed slot per character in lesson order (`src/profile/transfer.ts`) | Rejects any character not in the 46. A new format is unavoidable. |
| Speech | Browser text-to-speech with a Japanese voice (`src/speech.ts`) | Nothing. It already reads any Japanese text, including whole words. |
| Home grid | Draws the 46 hiragana as tiles (`src/screens/Home.tsx`) | Needs a way to switch between scripts and a separate view for words. |

## Learning design

A learner meets a new character in the first word that needs it, and a word opens up only once they know every
character in it. Words come first, without having to learn whole scripts before seeing a first sentence.

### What the learner practises

| Item | Prompt | Answered by | Scheduled |
| --- | --- | --- | --- |
| Character | Its sound, plus a word it appears in | Writing it | Yes, as now |
| Word | Its meaning and its sound | Writing the character being tested in the context of the word | Yes |
| Word | It written out | Choosing its meaning or reading | No, flashcards only, as now |
| Phrase | Its meaning and its sound | Filling in the blank, either a written character or a word, letter by letter | Yes |

### Order of introduction

- **Katakana through loanwords.** Each new katakana arrives in a loanword that uses mostly characters the learner
  already knows: コーヒー for コ and ヒ, テレビ for テ, レ and ビ. The meaning is usually easy to guess, so attention
  goes to the script.
- **Kanji through common words.** A kanji is taught when the next word on the list needs it, and its reading is
  learned as part of that word. Lists of on'yomi and kun'yomi aren't taught on their own.
- **Words open up from the characters the learner knows.** A word becomes available once every character in it has
  reached box 2 or above, so new words come from what's already learned instead of a fixed list order.
- **A daily limit on new items**, for example at most 5 new characters or 10 new words a day, so reviews don't pile
  up faster than they can be cleared.

### How the current scheduling carries over

- **One Leitner card per item and skill.** Writing 猫 and reading 猫 are tracked separately, because a learner can
  know one without the other.
- **Review all works on one set at a time.** Writing everything stops being practical after a few hundred items. A
  learner sweeps one set: hiragana, katakana, one lesson group of words, one level of kanji, or one phrase category.
- **Practice keeps its mix**, now across sets: mostly the stalest items, plus a sample of well-known ones.
- **Relearning keeps working the same way.** A missed word or phrase loops through the guided version and then
  recall, and only the first attempt in a session moves its card.
- **Lookalike groups across scripts** for multiple-choice options and mistake hints: へ and ヘ, り and リ, カ and
  力, ロ and 口, ニ and 二.

### Writing a word

The drawing pad still takes one character at a time, with the word shown around the blank and each finished
character filled in. The word passes if no character goes over the current mistake limit (more than one mistake is
a fail). Each character's result also counts towards that character's own card, so writing words keeps the
characters in them fresh.

### Phrase categories

Phrases come in categories for real situations, with travel first. A learner picks a category, such as Konbini
before a trip, and practises it as a set. Each phrase is marked as one they say or one they'll hear, because shop
staff use set phrases at full speed, and recognising them matters as much as saying your own.

| Category | You say | You'll hear |
| --- | --- | --- |
| Basics | すみません (excuse me / sorry) · お願いします (please) · ありがとうございます (thank you) · 大丈夫です (I'm fine / no thanks) | 少々お待ちください (one moment, please) |
| Numbers and prices | いくらですか (how much is it?) · 二人です (two people) | 千五百円です (that's 1,500 yen) |
| Konbini | 袋お願いします (a bag, please) · はい、お願いします (yes, please) · 大丈夫です (no thanks) | いらっしゃいませ (welcome) · 袋はご利用ですか (do you need a bag?) · 温めますか (shall I heat it up?) · ポイントカードはお持ちですか (do you have a points card?) |
| Restaurant | これをください (this one, please) · おすすめは何ですか (what do you recommend?) · お会計お願いします (the bill, please) · ごちそうさまでした (thank you for the meal) | 何名様ですか (how many people?) · ご注文はお決まりですか (are you ready to order?) |
| Getting around | 〜駅はどこですか (where is 〜 station?) · この電車は〜に止まりますか (does this train stop at 〜?) · 〜までお願いします (to 〜, please, in a taxi) | 次は〜です (the next stop is 〜) · ドアが閉まります (the doors are closing) |
| Shopping | カードで払えますか (can I pay by card?) · 見ているだけです (I'm just looking) | 何かお探しですか (are you looking for anything?) · 現金のみです (cash only) |
| Hotel | チェックインお願いします (check-in, please) · 荷物を預けられますか (can I leave my luggage?) | パスポートをお願いします (your passport, please) |
| Help | トイレはどこですか (where is the toilet?) · 英語を話せますか (do you speak English?) · もう一度お願いします (once more, please) · 分かりません (I don't understand) | 大丈夫ですか (are you OK?) |

These phrases are a starting draft. A native speaker must check the full list before it ships.

- **Phrases the learner will hear are practised by listening.** They hear the phrase and pick its meaning, with no
  writing. Phrases they say use the fill-in-the-blank exercise.
- **Kanji don't hold phrases back.** Travel phrases need kanji early (会計, 駅, 袋). Kanji the learner hasn't
  learned are shown with their reading above them, and blanks only cover characters they know. So Konbini and
  Restaurant can open once hiragana and katakana are done, long before those kanji are learned.
- **Phrases with a slot.** Phrases with 〜 take a swappable word: a station name, a number of people, a price. One
  phrase then covers many real situations, and the Numbers and prices category teaches what goes in the slots.
- **A category is also a set**, so Review all works on one category at a time, for example the whole Konbini set
  the week before a trip.
- **Phrases are written by hand for each category.** Tatoeba supplies extra example sentences for words being
  learned, but its sentences aren't grouped by situation.

## Data and sources

Free, openly licensed sources cover strokes, words, kanji and example sentences. They all require credit, and some
require that copies use the same licence. That's how the app already handles KanjiVG: the data is downloaded at
build time, not committed, and it stays under its own licence.

| Need | Source | Licence | Notes |
| --- | --- | --- | --- |
| Stroke order for katakana and kanji | [KanjiVG](https://kanjivg.tagaini.net/) | CC BY-SA 3.0 | Already the hiragana source. Covers the JIS level 1 and 2 kanji. Katakana coverage to be confirmed by running `pnpm strokes` over the katakana list. |
| Words: readings, meanings, how common they are | [JMdict](https://www.edrdg.org/edrdg/license.html) (EDRDG) | CC BY-SA 4.0 | Its frequency tags help pick the first few thousand words. [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) publishes it as JSON. |
| Kanji meanings, readings, school grade | [KANJIDIC2](https://www.edrdg.org/edrdg/license.html) (EDRDG) | CC BY-SA 4.0, plus extra KANJIDIC conditions | The SKIP codes have their own licence. Leave them out. |
| Extra example sentences with English | [Tatoeba](https://tatoeba.org/en/downloads) | CC BY 2.0 FR | The Japanese–English pairs mostly come from the Tanaka Corpus, now under CC BY. Recordings have per-speaker licences, some non-commercial, so don't use them. |
| Travel phrases | Written by hand for each category | The project's own | Checked by a native speaker before release. |
| Audio | Browser text-to-speech | None needed | Already used. It handles whole words and phrases. |

- **Build the word list by hand.** A full dictionary is far too large to ship and mostly irrelevant. A script picks
  about 1,000 to 2,000 common words by frequency tag, and those picks are reviewed by hand. The reviewed list is
  committed. The full dictionary isn't.
- **Credits.** The app's credits line and the README need an entry for each new source, in the same form as the
  existing KanjiVG credit.
- **Licence check.** The Kana Sketch License adds conditions that the share-alike sources don't allow. Keeping their
  data separate from the code, as the README already does for KanjiVG, has to hold for every new source. Get this
  checked properly before release; this proposal isn't legal advice.

## Technical changes

Three changes affect nearly everything else and come first: a list of items with stable ids, cards that track each
item and skill separately, and transfer code version 2.

### Item catalogue

- **One `Item` type** replaces `Kana`: `{ id, kind: "char" | "word" | "phrase", set, text, reading, meaning?, chars }`.
  `chars` lists the characters an item is made of, which decides when it opens up.
- **Stable ids that don't depend on list order.** A character's id is the character itself. A word's id is its
  JMdict entry number. A phrase's id is a slug of its category and text. Reordering or growing a list never changes
  an existing id.
- **Sets** such as `hiragana`, `katakana`, `words-1`, `kanji-g1` and `phrases-konbini` group items for Review all,
  the home grid and data that loads only when needed.
- **`kanaFor()` becomes `itemFor()`.** It still fails loudly on an unknown id.

### Deck and stats

- **Card keys become `skill:id`**, for example `write:あ` or `read:1467640`. When an existing save loads, bare keys
  like `あ` are renamed to `write:あ`, alongside the deck-only save migration `loadProfile()` already does.
- **Stats stay per character.** Words and phrases get a smaller record: reviews, how many were remembered, and when
  last practised.
- **The scheduling code itself needs no changes.**

### Transfer code version 2

- **Only the items the learner has started are stored**, each with its id. Version 1 had a slot for every one of the
  46 characters, which doesn't work for a list that keeps growing. Version 1 codes keep importing.
- **A full profile won't fit in a QR code.** About 1,200 characters is fine for 46 kana, but a few thousand cards
  won't fit. Keep the QR code for small profiles and add download and upload of a profile file for large ones.

### Stroke data and bundle size

- **`pnpm strokes` builds one file per set**, and the app loads a set's file only when it's first opened. Stroke
  data for a couple of thousand kanji would make the first load far too large if it were all bundled.
- **Check stroke data for every character in every list** when the data is built, the same way `pnpm strokes`
  already checks the 46 hiragana.

### Stroke grader

- **Collect kanji attempts** with the existing Save drawing and `grader.html` tools before tuning. Many kanji
  strokes are short ticks, and they crowd together far more than kana strokes do.
- **Tolerances may need to scale with stroke length or the number of strokes.** Every labelled hiragana example has
  to keep passing, as `src/stroke/examples.test.ts` already requires.

### Screens

- **Home** gets a set switcher above the grid, a count of words, and Review all for each set.
- **A word and phrase writing screen** builds on `Review`: the word or phrase shown with a blank, filled in as each
  character is drawn.
- **Lessons** introduce a new character with the word that brought it in.
- **Phrase categories** get their own list, with a listening mode for phrases the learner will hear.

## Phases

```mermaid
flowchart TD
  P1["Phase 1 · Foundations<br/>Item catalogue, skill:id cards, transfer code v2"]
  P2["Phase 2 · Katakana through loanwords<br/>Katakana strokes, set switcher, word-writing screen"]
  P3["Phase 3 · Vocabulary<br/>Hand-reviewed word list, read and write skills, daily limit"]
  P4["Phase 4 · Kanji through words<br/>Labelled kanji attempts, grader tuning, data per set"]
  P5["Phase 5 · Travel phrases by category<br/>Konbini, restaurant, getting around and more"]
  P1 --> P2 --> P3 --> P4
  P3 --> P5
```

| Phase | Ships | Done when |
| --- | --- | --- |
| 1 · Foundations | Item catalogue, `skill:id` cards, transfer code version 2. Nothing a learner can see changes. | Old saves and version 1 codes import with nothing lost. |
| 2 · Katakana through loanwords | Katakana strokes, set switcher, the first loanwords, the word-writing screen. | The grader agrees with labelled katakana attempts. |
| 3 · Vocabulary | Word-list script from JMdict, a hand-reviewed list, separate read and write skills, a daily new-item limit. | Daily reviews stay manageable under the new-item limit. |
| 4 · Kanji through words | Labelled kanji attempts, grader tuning, kanji taught by the words that need them, data loaded per set. | The grader agrees on kanji, or kanji ship for reading only. |
| 5 · Travel phrases by category | Phrase categories, listening mode, fill-in-the-blank writing, slot phrases. Can start right after Phase 3. | A native speaker has checked every phrase in a category. |

Each phase ships on its own, so the app stays usable the whole way through. Phase 4 is the one most likely to slip.
If the grader can't handle kanji reliably, kanji can ship for reading only, and Phase 5 doesn't depend on it.

## Risks

The biggest risk is the stroke grader on kanji. Nothing has tested it there, and it can wrongly fail a correct
character. One-box demotion and relearning only partly soften that.

| Risk | Effect | Mitigation |
| --- | --- | --- |
| The grader can't handle kanji reliably | Correct characters get failed and learners lose trust in it | Collect labelled kanji attempts before Phase 4. If accuracy stays low, ship kanji with recognition only and make writing optional. |
| Too many reviews pile up | Once there are hundreds of words, daily reviews outgrow a short session | Daily limit on new items, Review all for one set at a time, and words count towards their characters' cards. |
| Transfer v2 loses progress | A bad migration wipes a learner's saved progress | Round-trip tests on real version 1 codes. Keep the old save in storage until the new one has been read back successfully. |
| Share-alike licences clash with the Kana Sketch License | Can't legally ship the bundled data | Keep the data separate from the code, as with KanjiVG, and get a licence review before release. |
| Hand-written phrases are wrong or unnatural | Learners practise phrases that sound odd in Japan | A native speaker checks every category before it ships. |
| Bundle size | Slow first load on phones | Load each set's data only when it's first opened. |

## Open questions

- [ ] Should writing kanji be required, or can kanji be learned for reading only?
- [ ] Should romaji disappear from prompts once a learner finishes hiragana?
- [ ] Which word list comes first: JMdict frequency tags, or a hand-picked beginner list?
- [ ] How should dakuten and small kana be taught: as their own characters, or as marks added to a base character?
- [ ] Should the transfer QR code still be offered once a profile is too big for one code?
- [ ] Who checks the phrase lists, and should phrase categories open before the vocabulary phase is complete?

## References

- Cepeda, Vul, Rohrer, Wixted and Pashler (2008), [Spacing effects in learning: a temporal ridgeline of optimal
  retention](https://pubmed.ncbi.nlm.nih.gov/19076480/), *Psychological Science* 19(11). The basis for the current
  intervals.
- Karpicke and Roediger (2007), [Expanding retrieval practice promotes short-term retention, but equally spaced
  retrieval enhances long-term retention](https://profiles.wustl.edu/en/publications/expanding-retrieval-practice-promotes-short-term-retention-but-eq/).
- Naka (1995), [The effect of repeated writing on memory](https://pubmed.ncbi.nlm.nih.gov/7731365/), *Memory &
  Cognition* 23(1).
- [Leitner system](https://en.wikipedia.org/wiki/Leitner_system), Wikipedia.
- Licences: [EDRDG licence](https://www.edrdg.org/edrdg/license.html), [Tatoeba downloads](https://tatoeba.org/en/downloads),
  [KanjiVG](https://kanjivg.tagaini.net/).
