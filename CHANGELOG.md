# Changelog

What changed in each release of Kana Sketch, newest first. The app shows the entries a returning learner hasn't
seen yet, so write them for learners, not developers. `pnpm check` fails unless the newest entry's version matches
`package.json`.

## 0.4.0 - 2026-12-11

- New: katakana. Switch between Hiragana and Katakana above the grid to learn either one.
- Review, Practice, Review all and flashcards cover every character you've learned, from both scripts.
- Each writing prompt says which script to write, since か and カ share a sound.
- Transfer codes now hold katakana too. Codes from older versions still import; update the app on every device
  before moving progress between them.

## 0.3.0 - 2026-12-11

- Fairer stroke checking: it adjusts to the size and position you write at, and circles slant, length and placement
  slips as tips instead of failing the stroke.
- New: choose how strokes are checked in Settings, if you prefer the stricter original checker.

## 0.2.0 - 2026-12-05

- Practice and flashcards now mix in characters you know well, not just your weakest ones.
- Characters come back sooner: the longest gap between reviews is now one week.
- A missed character drops back one step instead of starting over, so one slip doesn't undo weeks of progress.
- New: Review all writes every character you've learned in one session. Home reminds you once a week.
- The app now shows its version, and what's new after an update.

## 0.1.0 - 2026-11-29

- Learn each hiragana from its sound and an animated stroke guide, then trace it and write it from memory.
- Spaced-repetition review, with feedback on stroke order, direction, position and shape.
- Practice picks the characters you've gone longest without seeing.
- Flashcards: read a character and pick its sound, or hear a sound and pick its character.
- Stats for each character, and moving your progress to another device by QR code or link.
