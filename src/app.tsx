import { useState } from "preact/hooks";
import { ALL_CHARS, kanaFor, lessonOrder, orderFrom, SCRIPT_LABELS, type Script } from "./data/kana";
import { phraseQueue, type Phrase, type PhraseFilter } from "./quiz/phrases";
import { swapCards, translateCards, type Card } from "./quiz/translate";
import type { Profile } from "./profile/profile";
import { loadProfile, saveProfile } from "./profile/storage";
import { importCodeFrom } from "./profile/transfer";
import { Toast } from "./components/Toast";
import { WhatsNew } from "./components/WhatsNew";
import { whatsNew } from "./changelog";
import { Changelog } from "./screens/Changelog";
import { Feedback } from "./screens/Feedback";
import { Flashcards } from "./screens/Flashcards";
import { OpenOverlay, type Overlay } from "./navigation";
import { openPage, phraseFilter, type Page } from "./pages";
import { Home } from "./screens/Home";
import { Phrases } from "./screens/Phrases";
import { Translate } from "./screens/Translate";
import { ImportConfirm } from "./screens/ImportConfirm";
import { Lesson } from "./screens/Lesson";
import { Review } from "./screens/Review";
import { Stats } from "./screens/Stats";
import { Settings } from "./screens/Settings";
import { Tips } from "./screens/Tips";
import { Transfer } from "./screens/Transfer";
import { leastRecentPick } from "./quiz/sketch";
import { dueChars, introduce, nextUnlearned, review, type Deck } from "./srs/leitner";
import { recordDrawing, recordReview } from "./stats/stats";
import { RELEASES, lastSeenVersion, markVersionSeen } from "./version";

const PRACTICE_SIZE = 10;

type Screen =
  | { name: "home" }
  | { name: "lesson"; char: string }
  | { name: "review"; title: string; queue: string[]; scheduled: boolean; single?: boolean }
  | { name: "flashcards"; queue: string[] }
  | { name: "phrases"; queue: Phrase[] }
  | { name: "translate"; title: string; queue: Card[] }
  | { name: "stats" }
  | { name: "transfer" }
  | { name: "tips" }
  | { name: "changelog" }
  | { name: "import"; code: string };

const HOME: Screen = { name: "home" };

// Learned characters, limited to one script's kana when one is given.
const learnedIn = (deck: Deck, script?: Script) => Object.keys(deck).filter((char) => !script || kanaFor(char).script === script);

const scopedTitle = (title: string, script?: Script) => (script ? `${SCRIPT_LABELS[script]} ${title.toLowerCase()}` : title);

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
  const [page, setPage] = useState<Page>(openPage.load);
  const [filter, setFilter] = useState<PhraseFilter>(phraseFilter.load);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const closeOverlay = () => setOverlay(null);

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
  const startReview = () => setScreen({ name: "review", title: "Review", queue: dueChars(deck, Date.now()), scheduled: true });
  const pickLearned = (script?: Script) =>
    leastRecentPick(learnedIn(deck, script), Object.fromEntries(Object.entries(profile.stats).map(([c, s]) => [c, s.lastPracticed])), PRACTICE_SIZE, Date.now());
  const startSketch = (script?: Script) =>
    setScreen({ name: "review", title: scopedTitle("Sketch", script), queue: pickLearned(script), scheduled: false });

  return (
    <OpenOverlay.Provider value={setOverlay}>
      {popup}
      <div style={{ display: overlay ? "none" : "contents" }}>{renderScreen()}</div>
      {overlay?.name === "settings" && <Settings onExit={closeOverlay} />}
      {overlay?.name === "feedback" && (
        <Feedback
          drawing={overlay.drawing}
          onSent={() => {
            closeOverlay();
            setFeedbackSent(true);
          }}
          onExit={closeOverlay}
        />
      )}
      {feedbackSent && <Toast message="Thanks! Feedback sent." onDone={() => setFeedbackSent(false)} />}
    </OpenOverlay.Provider>
  );

  function renderScreen() {
    switch (screen.name) {
      case "home":
        return (
          <Home
            deck={deck}
            page={page}
            onPage={(next) => {
              openPage.save(next);
              setPage(next);
            }}
            filter={filter}
            onFilter={(next) => {
              phraseFilter.save(next);
              setFilter(next);
            }}
            onPhrases={() => setScreen({ name: "phrases", queue: phraseQueue(deck, PRACTICE_SIZE, filter) })}
            onTranslate={() => setScreen({ name: "translate", title: "Translate", queue: translateCards(PRACTICE_SIZE, filter) })}
            onSwaps={() => setScreen({ name: "translate", title: "Swap a word", queue: swapCards(PRACTICE_SIZE, filter) })}
            next={next}
            due={due}
            onLearn={learnNext}
            onReview={startReview}
            onSketch={startSketch}
            onSketchFrom={(char) =>
              setScreen({ name: "review", title: `${SCRIPT_LABELS[kanaFor(char).script]} in order`, queue: orderFrom(char), scheduled: false })
            }
            onFlashcards={(script) => setScreen({ name: "flashcards", queue: pickLearned(script) })}
            onPick={(char) =>
              setScreen(deck[char] ? { name: "review", title: "Sketch", queue: [char], scheduled: false, single: true } : { name: "lesson", char })
            }
            onStats={() => setScreen({ name: "stats" })}
            onTransfer={() => setScreen({ name: "transfer" })}
            onTips={() => setScreen({ name: "tips" })}
            onChangelog={() => setScreen({ name: "changelog" })}
            onFeedback={() => setOverlay({ name: "feedback" })}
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
                if (retry || !screen.scheduled) return { ...p, stats: drawn };
                return { ...p, deck: review(p.deck, char, remembered, now), stats: recordReview(drawn, char, remembered, now) };
              })
            }
            exitWhenDone={screen.single}
            onExit={goHome}
          />
        );
      case "flashcards":
        return <Flashcards initialQueue={screen.queue} learned={Object.keys(deck)} onExit={goHome} />;
      case "phrases":
        return (
          <Phrases
            initialQueue={screen.queue}
            deck={deck}
            onLearned={(char) => commit((p) => ({ ...p, deck: introduce(p.deck, char, Date.now()) }))}
            onExit={goHome}
          />
        );
      case "translate":
        return <Translate title={screen.title} initialQueue={screen.queue} onExit={goHome} />;
      case "stats":
        return <Stats profile={profile} onExit={goHome} />;
      case "tips":
        return <Tips onExit={goHome} />;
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
