import { useState } from "preact/hooks";
import { ALL_CHARS, kanaFor, lessonOrder } from "./data/kana";
import { phraseQueue, type Phrase } from "./quiz/phrases";
import type { Profile } from "./profile/profile";
import { loadProfile, saveProfile } from "./profile/storage";
import { importCodeFrom } from "./profile/transfer";
import { WhatsNew } from "./components/WhatsNew";
import { whatsNew } from "./changelog";
import { Changelog } from "./screens/Changelog";
import { Flashcards, type FlashcardMode } from "./screens/Flashcards";
import { loadPage, savePage, type Page } from "./pages";
import { Home } from "./screens/Home";
import { Phrases } from "./screens/Phrases";
import { ImportConfirm } from "./screens/ImportConfirm";
import { Lesson } from "./screens/Lesson";
import { Review } from "./screens/Review";
import { Stats } from "./screens/Stats";
import { Settings } from "./screens/Settings";
import { Tips } from "./screens/Tips";
import { Transfer } from "./screens/Transfer";
import { allChars, dueChars, fullReviewSuggested, introduce, nextUnlearned, practicePick, review, type Deck } from "./srs/leitner";
import { recordDrawing, recordReview } from "./stats/stats";
import { RELEASES, lastSeenVersion, markVersionSeen } from "./version";

const PRACTICE_SIZE = 10;

type Screen =
  | { name: "home" }
  | { name: "lesson"; char: string }
  | { name: "review"; title: string; queue: string[]; full?: boolean; single?: boolean }
  | { name: "flashcards"; mode: FlashcardMode; queue: string[] }
  | { name: "phrases"; queue: Phrase[] }
  | { name: "stats" }
  | { name: "transfer" }
  | { name: "tips" }
  | { name: "settings" }
  | { name: "changelog" }
  | { name: "import"; code: string };

const HOME: Screen = { name: "home" };

function initialScreen(): Screen {
  const code = location.hash ? importCodeFrom(location.hash) : null;
  return code ? { name: "import", code } : HOME;
}

const clearImportHash = () => history.replaceState(null, "", location.pathname + location.search);

// Releases to announce on this load. A brand-new learner is marked up to date straight away, so later updates show.
function unseenReleases(profile: Profile) {
  const unseen = whatsNew(RELEASES, lastSeenVersion(), Object.keys(profile.deck).length > 0);
  if (unseen.length === 0) markVersionSeen();
  return unseen;
}

export function App() {
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [unseen, setUnseen] = useState(() => unseenReleases(profile));
  const [page, setPage] = useState<Page>(loadPage);

  const popup = unseen.length > 0 && (
    <WhatsNew
      releases={unseen}
      onClose={() => {
        markVersionSeen();
        setUnseen([]);
      }}
      onChangelog={() => setScreen({ name: "changelog" })}
    />
  );

  const commit = (update: (profile: Profile) => Profile) =>
    setProfile((current) => {
      const updated = update(current);
      saveProfile(updated);
      return updated;
    });

  const { deck } = profile;
  const due = dueChars(deck, Date.now());
  const nextChar = nextUnlearned(page === "phrases" ? ALL_CHARS : lessonOrder(page), deck);
  const next = nextChar ? kanaFor(nextChar) : undefined;
  const goHome = () => setScreen(HOME);
  const learnNext = () => nextChar && setScreen({ name: "lesson", char: nextChar });
  const startReview = () => setScreen({ name: "review", title: "Review", queue: dueChars(deck, Date.now()) });

  return (
    <>
      {popup}
      {renderScreen()}
    </>
  );

  function renderScreen() {
    switch (screen.name) {
      case "home":
        return (
          <Home
            deck={deck}
            page={page}
            onPage={(next) => {
              savePage(next);
              setPage(next);
            }}
            onPhrases={() => setScreen({ name: "phrases", queue: phraseQueue(deck, PRACTICE_SIZE) })}
            next={next}
            dueCount={due.length}
            onLearn={learnNext}
            onReview={startReview}
            fullReviewSuggested={fullReviewSuggested(profile.lastFullReview, Date.now())}
            onReviewAll={() => setScreen({ name: "review", title: "Review all", queue: allChars(deck), full: true })}
            onPractice={() => setScreen({ name: "review", title: "Practice", queue: practicePick(deck, PRACTICE_SIZE, Date.now()) })}
            onFlashcards={(mode) => setScreen({ name: "flashcards", mode, queue: practicePick(deck, PRACTICE_SIZE, Date.now()) })}
            onPick={(char) =>
              setScreen(deck[char] ? { name: "review", title: "Practice", queue: [char], single: true } : { name: "lesson", char })
            }
            onStats={() => setScreen({ name: "stats" })}
            onTransfer={() => setScreen({ name: "transfer" })}
            onTips={() => setScreen({ name: "tips" })}
            onSettings={() => setScreen({ name: "settings" })}
            onChangelog={() => setScreen({ name: "changelog" })}
          />
        );
      case "lesson":
        return (
          <Lesson
            key={screen.char}
            kana={kanaFor(screen.char)}
            next={next}
            dueCount={due.length}
            onNext={learnNext}
            onLearned={(char, mistakes) =>
              commit((p) => {
                const now = Date.now();
                return { ...p, deck: introduce(p.deck, char, now), stats: recordDrawing(p.stats, char, mistakes, now) };
              })
            }
            onReview={startReview}
            onExit={goHome}
          />
        );
      case "review":
        return (
          <Review
            key={screen.title}
            title={screen.title}
            initialQueue={screen.queue}
            next={next}
            onLearn={learnNext}
            onGrade={(char, remembered, mistakes, retry) =>
              commit((p) => {
                const now = Date.now();
                const drawn = mistakes ? recordDrawing(p.stats, char, mistakes, now) : p.stats;
                if (retry) return { ...p, stats: drawn };
                return { ...p, deck: review(p.deck, char, remembered, now), stats: recordReview(drawn, char, remembered, now) };
              })
            }
            onComplete={screen.full ? () => commit((p) => ({ ...p, lastFullReview: Date.now() })) : undefined}
            exitWhenDone={screen.single}
            onExit={goHome}
          />
        );
      case "flashcards":
        return <Flashcards key={screen.mode} mode={screen.mode} initialQueue={screen.queue} learned={Object.keys(deck)} onExit={goHome} />;
      case "phrases":
        return (
          <Phrases
            initialQueue={screen.queue}
            deck={deck}
            onLearned={(char) => commit((p) => ({ ...p, deck: introduce(p.deck, char, Date.now()) }))}
            onExit={goHome}
          />
        );
      case "stats":
        return <Stats profile={profile} onExit={goHome} />;
      case "tips":
        return <Tips onExit={goHome} />;
      case "settings":
        return <Settings onExit={goHome} />;
      case "changelog":
        return <Changelog onExit={goHome} />;
      case "transfer":
        return <Transfer profile={profile} onImport={(code) => setScreen({ name: "import", code })} onExit={goHome} />;
      case "import":
        return (
          <ImportConfirm
            code={screen.code}
            onConfirm={(imported) => {
              commit(() => imported);
              clearImportHash();
              goHome();
            }}
            onCancel={() => {
              clearImportHash();
              goHome();
            }}
          />
        );
    }
  }
}
