# Changelog

What changed in each release of Kana Sketch, newest first. Write for learners, not developers, and just name each
feature or change. `pnpm check` fails unless the newest entry's version matches `package.json`.

- **Top-level bullets** are new features. The app pops them up for returning learners when the version ends in `.0`.
- **Bullets under `### Details`** are fixes, adjustments and iterations. They appear only in the app's changelog screen.
- **Patches** (`0.6.1`, `0.6.2`) never pop up. Put everything in them under `### Details`.

## 0.8.0 - 2026-12-31

- New: Sketch in order. Write the hiragana or katakana chart in sequence, a i u e o, ka ki ku ke ko and on, from the
  start or from any kana you tap.

## 0.7.0 - 2026-12-31

- New: Translate. See a phrase in English and give the Japanese. Type it in romaji or kana to have it checked word by
  word, or show the answer and grade yourself.

### Details

- Phrases: "Please" now says when おねがいします is used.
- Phrases: tap a word in the translation to highlight the Japanese for it while practising, like "English" for えいご.
- Phrases: a long phrase no longer wraps with か or another particle alone on the next line.
- Stroke checking: a plain bottom bar on も, a looser え and more ways to write the tick of な are accepted.
- Stroke checking: a narrow ら is no longer mistaken for う.
- Stroke checking: when the second part of a bent stroke is too long, like the first stroke of マ, the note says so and
  no longer asks you to move the next stroke.
- Stroke checking: the strokes of シ and ン, or ツ and ソ, get a note when their starts don't line up.
- Reviews: kana you missed moments apart come back together, not one at a time.
- Flash cards: after a wrong pick, the cards themselves show the answer.
- Sending feedback takes you straight back to where you were.

## 0.6.2 - 2026-12-27

### Details

- Stroke checking: a finished drawing that looks more like another kana, like コ when you're asked for マ, no longer passes.
- Stroke checking: a stroke that cuts through the one it should start on, like the last stroke of テ, or a short stroke
  drawn far too long, like the third of ホ, is now rejected.
- Stroke checking: a straight stroke pointing the wrong way, like the second of ハ drawn nearly flat, or one that misses
  a crossing, like the second of ヌ, is now rejected.
- Stroke checking: a hook that's too big, like the second stroke of せ, gets a note about the hook, not about tilting the
  whole stroke.
- Stroke checking: straight strokes get a note about their tilt sooner, and there's more room in where strokes join.
- Phrases: added よろしくおねがいします for meeting someone, a table for three, and three people at a ticket counter. Asking
  for two adults is now simply two people, ふたりおねがいします.
- The what's-new popup only appears for new features. Fixes are listed here.

## 0.6.1 - 2026-12-23

- Phrases read the particle は aloud as "wa", so ふくろはいりますか no longer sounds like "fukuro hairimasu ka".
- Every screen has a 🔧 to open Settings, and Back returns you to where you were, mid-lesson or mid-review.

### Details

- Settings: romaji and pitch accent share a Phrases section, with one example phrase showing both, while answering and
  after.
- Stroke checking: a stroke that joins an earlier one at the wrong spot, like the second stroke of ク starting at the
  very tip of the first, gets a note pointing to where it should join.
- Stroke checking: a ゜ or ゛ a little off from where it belongs is accepted with a nudge, not rejected.
- Report grading shows the drawing you're about to send, with accepted strokes in ink and rejected ones in red.
- Choices in Settings, the stroke checker demo and the feedback form are compact joined buttons.
- Back buttons and the 📣 🔧 buttons on Home sit on your thumb's side, and move over when you switch to left-handed.
- Settings: with no Japanese voice, audio switches off with a clear warning and a button to check for voices again.

## 0.6.0 - 2026-12-22

- New: pitch accent in phrases. A line over the kana marks where your voice goes high.
- New: phrase categories. Practise basics, konbini, restaurant, travel, transit or sightseeing phrases.
- 54 new phrases, including how to order food.
- New: turn audio off, or pick a different Japanese voice, in Settings.
- New: spoken feedback settings. Choose when the app reads aloud by itself: all the time, on answer (now the default), or only when you tap 🔊.
  Under Detailed, pick each moment, such as tracing a new kana or answering a phrase card.
- Stroke order is taught, not failed: draw strokes out of order and the pad wipes them, shows the stroke that comes
  next, and lets you carry on. It no longer counts against you in reviews.
- New: send feedback with the 📣 beside the title on Home, or tap "Report grading" under the drawing pad to send a drawing that
  was graded wrong.

### Details

- The missing kana in a phrase is a box, so it doesn't look like a pitch line.
- On-device voices are picked before online and robotic ones.
- With audio off, the 🔇 button opens Settings, and going back returns you to where you were.
- Settings: show or hide pitch accent.
- Settings: the stroke checker demo can keep wrong strokes on the pad or make you redraw them, as lessons do, and you
  can pick any kana to try or shuffle to a random one.
- The Phrases tab remembers the category you picked.
- Only one tapped word stays highlighted in the phrase list.
- Each phrase in the list has a 🔊 button to hear it.
- Flash cards: a wrong pick says what you picked, so you learn that one too; the right answer is still highlighted.
- A stroke drawn backwards gets its "start here" circle where that stroke really starts.
- The two dashes of ゛ drawn the wrong way round are caught as a stroke-order slip.
- A short hooked stroke drawn without its hook, like the left tick of ふ, passes with a note to add the hook.
- Settings moved to a 🔧 button beside the title on Home.
- The kana charts line up by vowel, a i u e o, with gaps where a row has no kana, like a printed chart.

## 0.5.0 - 2026-12-14

- New (experimental): Phrases. Fill in a missing kana in everyday phrases, and pick up new kana along the way.
- Review is the only thing that changes your schedule. Sketch and Flash cards under each tab are free practice.
- Practice and Review all are replaced by Sketch.

### Details

- Settings: choose when romaji shows in phrases.
- The app reopens on the tab you last used.
- Hiragana and katakana prompts are colour-coded.
- Read it and Hear it are now one Flash cards drill.
- Tapping a learned kana on the grid sketches it without changing its schedule.

## 0.4.0 - 2026-12-12

- New: katakana.
- New: diacritics, like が and ぱ.
- Review, Practice and flashcards cover both scripts.
- Transfer codes cover every kana. Update the app on every device before transferring.
- New: try each stroke checker on a practice pad in Settings.

### Details

- Writing prompts name the script to write.
- Short ticks, like in な, む and ふ, pass without their end flick.
- A short stroke curved the wrong way gets a note instead of a retry.
- Tracing plays the stroke order before showing the hint.
- Long changelog entries are no longer cut off.

## 0.3.0 - 2026-12-11

- Fairer stroke checking.
- New: choose the stroke checker in Settings.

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
