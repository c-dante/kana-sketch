# Proposal 0002: Translate, practising phrases as language

- **Status:** Translate built in 0.7.0; swap drills built but shown on the dev server only; the rest is proposed
- **Date:** 2026-12-26
- **Scope:** A phrase mode where you produce the Japanese for an English prompt, typed or aloud

## Motivation

Learner feedback on 0.6.1: phrase learning should be more about language than kana. Today's phrase practice hides one
kana to fill in, so it tests reading, not whether you could say the phrase. The feedback suggested speaking drills,
swapping one word in a sentence, shadowing, and setting a specific goal.

## The idea

You see the English and produce the Japanese, typed or aloud.

```
Translate · 8 left

   "Where is the station?"

   [ eki wa doko desu ka        ]
   [ Check ]    [ Show answer ]
```

- **Type it** in romaji or kana, so nobody needs a Japanese keyboard. Ignore spaces, capitals and punctuation. Accept
  common spellings: `ha` or `wa` for は, `o` or `ou` for long vowels.
- **Check word by word**, using the parts each phrase already has: "just the particle: を, not は", not only "wrong".
- **Or say it aloud**: Show answer, compare, then Got it or Missed it.
- **Afterwards** show the full phrase with romaji, pitch and audio, following Settings. Misses go to the back of the
  queue, as in phrase practice.

## Decisions so far

- **Where it lives:** a second button beside Practice phrases, with the same category filter.
- **Several right answers:** other answers listed with a phrase count too, like ありがとう and ありがとうございます for
  thanks. "That was right" overrules a typed answer that's correct but not listed.
- **Japanese to English:** later, and only self-graded. Checking typed English would reject too many good translations.
- **Swap drills:** a third button. Each card shows a sentence and asks for it with one word changed, and that answer is
  the next card's sentence. Phrases differing only in their first noun form a drill, once a category has three.
  Hidden from learners until it's reworked: there's too much text, it's unclear what to do, and it's too easy to show
  an answer by accident.
- **Speaking:** checking speech and pitch is a separate piece of work. For now, saying it aloud is self-graded.
- **Handwriting:** left out. Drawing a whole phrase is slow, and the pad doesn't teach small kana or ー, which 21 of the
  76 phrases use.

## Later

- **Shadowing:** hear a phrase and repeat it straight away.
- **Spaced review for phrases:** needs saved progress per phrase, so wait until Translate has proved useful.
- **Goals:** a number of phrases by a date, such as travel phrases before a trip.

## Open questions

- Does typing help on a phone, or does everyone end up using Show answer?
- "Please" and "excuse me" fit several situations. Do those cards need a hint about which one is meant?
