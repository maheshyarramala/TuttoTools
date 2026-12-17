import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
  Upload,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { downloadBlob } from '../../services/fileService';
import {
  computeDeckStats,
  createDefaultFlashcardDecks,
  FLASHCARD_STORAGE_KEY,
  getLocalIsoDate,
  isCardDueToday,
  parseFlashcardsCsvImport,
  parseFlashcardsJsonImport,
  safeReadStorageJson,
  safeWriteStorageJson,
  scheduleFlashcardReview,
  serializeFlashcardsCsv,
  shuffleArray,
  type FlashcardDeck,
  type FlashcardItem,
  type FlashcardRating,
} from '../../services/education/studyToolsService';
import type { ToolDefinition } from '../../types/tool';

/** Safe inline formatter (**bold**, *italic*, `code`, newlines) without raw HTML injection. */
function renderFormattedInline(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return (
      <Fragment key={lineIdx}>
        {tokens.map((tok, i) => {
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return <strong key={i}>{tok.slice(2, -2)}</strong>;
          }
          if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
            return <em key={i}>{tok.slice(1, -1)}</em>;
          }
          if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
            return (
              <code
                key={i}
                className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.9em] text-blue-800 dark:bg-slate-800 dark:text-blue-300"
              >
                {tok.slice(1, -1)}
              </code>
            );
          }
          return <Fragment key={i}>{tok}</Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </Fragment>
    );
  });
}

function isFlashcardDeckArray(raw: unknown): raw is FlashcardDeck[] {
  return Array.isArray(raw) && raw.every((d) => Boolean(d && typeof d === 'object' && Array.isArray((d as FlashcardDeck).cards)));
}

export default function FlashcardMakerTool({ tool }: { tool: ToolDefinition }) {
  const todayIso = useMemo(() => getLocalIsoDate(), []);
  const [{ value: initialDecks, error: loadWarning }] = useState(() =>
    safeReadStorageJson<FlashcardDeck[]>(
      FLASHCARD_STORAGE_KEY,
      createDefaultFlashcardDecks(todayIso),
      isFlashcardDeckArray,
    ),
  );

  const [decks, setDecks] = useState<FlashcardDeck[]>(initialDecks);
  const [activeDeckId, setActiveDeckId] = useState<string>(initialDecks[0]?.id ?? '');
  const [mode, setMode] = useState<'study' | 'manage'>('study');
  const [studyFilter, setStudyFilter] = useState<'all' | 'due'>('all');
  const [cardOrderIds, setCardOrderIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Deck form
  const [showNewDeck, setShowNewDeck] = useState(false);
  const [deckName, setDeckName] = useState('');
  const [deckDesc, setDeckDesc] = useState('');
  const [deckCat, setDeckCat] = useState('General');
  const [deckTags, setDeckTags] = useState('');

  // Card form
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [cardTags, setCardTags] = useState('');
  const [cardError, setCardError] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    loadWarning ? { kind: 'error', text: loadWarning } : null,
  );
  const [confirmDeleteDeck, setConfirmDeleteDeck] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const res = safeWriteStorageJson(FLASHCARD_STORAGE_KEY, decks);
    if (!res.ok) {
      queueMicrotask(() => {
        if (!cancelled) {
          setNotice({ kind: 'error', text: res.error ?? 'Storage quota reached.' });
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [decks]);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) ?? decks[0] ?? null,
    [decks, activeDeckId],
  );

  const eligibleCards = useMemo(() => {
    if (!activeDeck) return [];
    if (studyFilter === 'due') {
      return activeDeck.cards.filter((c) => isCardDueToday(c, todayIso));
    }
    return activeDeck.cards;
  }, [activeDeck, studyFilter, todayIso]);

  const orderedCards = useMemo(() => {
    const byId = new Map(eligibleCards.map((c) => [c.id, c]));
    const inOrder = cardOrderIds.map((id) => byId.get(id)).filter((c): c is FlashcardItem => Boolean(c));
    const missing = eligibleCards.filter((c) => !cardOrderIds.includes(c.id));
    return [...inOrder, ...missing];
  }, [eligibleCards, cardOrderIds]);

  const safeIdx = orderedCards.length > 0 ? Math.min(currentIndex, orderedCards.length - 1) : 0;
  const currentCard = orderedCards[safeIdx] ?? null;
  const deckStats = useMemo(
    () => (activeDeck ? computeDeckStats(activeDeck, todayIso) : null),
    [activeDeck, todayIso],
  );

  const handleNext = useCallback(() => {
    if (orderedCards.length <= 1) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % orderedCards.length);
  }, [orderedCards.length]);

  const handlePrev = useCallback(() => {
    if (orderedCards.length <= 1) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + orderedCards.length) % orderedCards.length);
  }, [orderedCards.length]);

  const handleShuffle = () => {
    const shuffled = shuffleArray(eligibleCards.map((c) => c.id));
    setCardOrderIds(shuffled);
    setCurrentIndex(0);
    setIsFlipped(false);
    setNotice({ kind: 'success', text: 'Cards shuffled for this review session.' });
  };

  const handleRestartDeck = () => {
    setCardOrderIds(eligibleCards.map((c) => c.id));
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleRateCard = useCallback(
    (rating: FlashcardRating) => {
      if (!activeDeck || !currentCard) return;
      const updatedCard = scheduleFlashcardReview(currentCard, rating, todayIso);
      setDecks((prev) =>
        prev.map((d) =>
          d.id === activeDeck.id
            ? {
                ...d,
                updatedAt: todayIso,
                cards: d.cards.map((c) => (c.id === updatedCard.id ? updatedCard : c)),
              }
            : d,
        ),
      );
      setIsFlipped(false);
      if (orderedCards.length > 1) {
        setCurrentIndex((prev) => (prev + 1) % orderedCards.length);
      }
    },
    [activeDeck, currentCard, orderedCards.length, todayIso],
  );

  // Keyboard shortcuts during study mode
  useEffect(() => {
    if (mode !== 'study' || !currentCard) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (isFlipped && e.key === '1') {
        handleRateCard('again');
      } else if (isFlipped && e.key === '2') {
        handleRateCard('hard');
      } else if (isFlipped && e.key === '3') {
        handleRateCard('good');
      } else if (isFlipped && e.key === '4') {
        handleRateCard('easy');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, currentCard, isFlipped, handleNext, handlePrev, handleRateCard]);

  const handleCreateDeck = (e: FormEvent) => {
    e.preventDefault();
    const clean = deckName.trim();
    if (!clean) return;
    const id = `deck-${Date.now()}`;
    const next: FlashcardDeck = {
      id,
      name: clean,
      description: deckDesc.trim(),
      category: deckCat.trim() || 'General',
      tags: deckTags.split(',').map((s) => s.trim()).filter(Boolean),
      cards: [],
      updatedAt: todayIso,
    };
    setDecks((prev) => [...prev, next]);
    setActiveDeckId(id);
    setDeckName('');
    setDeckDesc('');
    setDeckTags('');
    setShowNewDeck(false);
    setMode('manage');
    setNotice({ kind: 'success', text: `Created deck "${clean}". Add your first flashcard below.` });
  };

  const handleSaveCard = (e: FormEvent) => {
    e.preventDefault();
    if (!activeDeck) return;
    const front = cardFront.trim();
    const back = cardBack.trim();
    if (!front || !back) {
      setCardError('Both Question (Front) and Answer (Back) are required.');
      return;
    }
    setCardError(null);
    const tags = cardTags.split(',').map((s) => s.trim()).filter(Boolean);

    if (editingCardId) {
      setDecks((prev) =>
        prev.map((d) =>
          d.id === activeDeck.id
            ? {
                ...d,
                updatedAt: todayIso,
                cards: d.cards.map((c) => (c.id === editingCardId ? { ...c, front, back, tags } : c)),
              }
            : d,
        ),
      );
      setEditingCardId(null);
      setNotice({ kind: 'success', text: 'Flashcard updated.' });
    } else {
      const nextCard: FlashcardItem = {
        id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        front,
        back,
        tags,
        reps: 0,
        intervalDays: 0,
        easeFactor: 2.5,
        dueDate: todayIso,
        correctCount: 0,
        hardCount: 0,
      };
      setDecks((prev) =>
        prev.map((d) =>
          d.id === activeDeck.id ? { ...d, updatedAt: todayIso, cards: [...d.cards, nextCard] } : d,
        ),
      );
      setNotice({ kind: 'success', text: 'Flashcard added to deck.' });
    }
    setCardFront('');
    setCardBack('');
    setCardTags('');
  };

  const handleDuplicateCard = (card: FlashcardItem) => {
    if (!activeDeck) return;
    const dup: FlashcardItem = {
      ...card,
      id: `fc-dup-${Date.now()}`,
      front: `${card.front} (Copy)`,
      reps: 0,
      intervalDays: 0,
      dueDate: todayIso,
      correctCount: 0,
      hardCount: 0,
    };
    setDecks((prev) =>
      prev.map((d) => (d.id === activeDeck.id ? { ...d, cards: [...d.cards, dup] } : d)),
    );
  };

  const handleDeleteCard = (cardId: string) => {
    if (!activeDeck) return;
    setDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id ? { ...d, cards: d.cards.filter((c) => c.id !== cardId) } : d,
      ),
    );
    if (editingCardId === cardId) {
      setEditingCardId(null);
      setCardFront('');
      setCardBack('');
      setCardTags('');
    }
  };

  const handleExportJson = () => {
    const payload = activeDeck ? [activeDeck] : decks;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `flashcards-${activeDeck ? activeDeck.name.toLowerCase().replace(/\s+/g, '-') : 'all'}.json`);
  };

  const handleExportCsv = () => {
    if (!activeDeck || activeDeck.cards.length === 0) return;
    const csv = serializeFlashcardsCsv(activeDeck);
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `flashcards-${activeDeck.id}.csv`);
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = parseFlashcardsJsonImport(text, todayIso);
    if (!res.ok || !res.decks) {
      setNotice({ kind: 'error', text: res.error ?? 'Invalid JSON flashcard file.' });
      return;
    }
    setDecks((prev) => [...prev, ...res.decks!]);
    setActiveDeckId(res.decks[0].id);
    setNotice({ kind: 'success', text: `Imported ${res.decks.length} deck(s).` });
  };

  const handleImportCsv = async (file: File | undefined) => {
    if (!file || !activeDeck) return;
    const text = await file.text();
    const res = parseFlashcardsCsvImport(text, todayIso);
    if (!res.ok || !res.cards) {
      setNotice({ kind: 'error', text: res.error ?? 'Invalid CSV flashcard file.' });
      return;
    }
    setDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id ? { ...d, cards: [...d.cards, ...res.cards!] } : d,
      ),
    );
    setNotice({ kind: 'success', text: `Added ${res.cards.length} flashcards from CSV into "${activeDeck.name}".` });
  };

  return (
    <ToolWorkspace
      tool={tool}
      hideResetButton
      headerActions={
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!activeDeck || activeDeck.cards.length === 0}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Import flashcards JSON"
            onChange={(e) => {
              void handleImportJson(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-label="Import flashcards CSV"
            onChange={(e) => {
              void handleImportCsv(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      }
    >
      <div className="space-y-5">
        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              notice.kind === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Deck Selector & Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <label htmlFor="fc-deck-select" className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
              Active Deck:
            </label>
            <select
              id="fc-deck-select"
              value={activeDeck?.id ?? ''}
              onChange={(e) => {
                setActiveDeckId(e.target.value);
                setCurrentIndex(0);
                setCardOrderIds([]);
                setIsFlipped(false);
              }}
              className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm font-semibold text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.cards.length} cards)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowNewDeck((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Deck
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Flashcard workspace mode"
            className="inline-flex rounded-lg border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-700 dark:bg-slate-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'study'}
              onClick={() => setMode('study')}
              className={`min-h-9 rounded-md px-3.5 text-xs font-semibold transition-colors ${
                mode === 'study'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
              }`}
            >
              Study Mode
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'manage'}
              onClick={() => setMode('manage')}
              className={`min-h-9 rounded-md px-3.5 text-xs font-semibold transition-colors ${
                mode === 'manage'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
              }`}
            >
              Create &amp; Edit Cards
            </button>
          </div>
        </div>

        {/* Create New Deck Drawer */}
        {showNewDeck && (
          <form
            onSubmit={handleCreateDeck}
            className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200 bg-white p-4 sm:grid-cols-2 dark:border-blue-900 dark:bg-slate-900"
          >
            <div>
              <label htmlFor="fc-new-deck-name" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Deck Name
              </label>
              <input
                id="fc-new-deck-name"
                type="text"
                required
                value={deckName}
                onChange={(e) => setDeckName(e.target.value)}
                placeholder="e.g. Indian Polity Articles"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fc-new-deck-cat" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Category &amp; Tags
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="fc-new-deck-cat"
                  type="text"
                  value={deckCat}
                  onChange={(e) => setDeckCat(e.target.value)}
                  placeholder="Category"
                  className="min-h-[44px] w-1/3 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <input
                  type="text"
                  aria-label="Deck tags"
                  value={deckTags}
                  onChange={(e) => setDeckTags(e.target.value)}
                  placeholder="Tags (comma-separated)"
                  className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="fc-new-deck-desc" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Description
              </label>
              <input
                id="fc-new-deck-desc"
                type="text"
                value={deckDesc}
                onChange={(e) => setDeckDesc(e.target.value)}
                placeholder="Short summary of this deck"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button
                type="button"
                onClick={() => setShowNewDeck(false)}
                className="min-h-[44px] rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Create Deck
              </button>
            </div>
          </form>
        )}

        {/* Deck Stats Strip */}
        {deckStats && activeDeck && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Due Today</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-blue-700 tabular-nums dark:text-blue-400">
                {deckStats.dueToday}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Studied / Total</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-zinc-950 tabular-nums dark:text-white">
                {deckStats.studied} / {deckStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Correct vs Difficult</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
                {deckStats.totalCorrect} <span className="text-sm font-normal text-zinc-400">/</span>{' '}
                <span className="text-amber-700 dark:text-amber-400">{deckStats.totalDifficult}</span>
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Deck Completion</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-zinc-950 tabular-nums dark:text-white">
                {deckStats.completionPct}%
              </p>
            </div>
          </div>
        )}

        {mode === 'study' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-700 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => {
                      setStudyFilter('all');
                      setCurrentIndex(0);
                      setIsFlipped(false);
                    }}
                    className={`min-h-9 rounded-md px-3 text-xs font-semibold ${
                      studyFilter === 'all'
                        ? 'bg-white text-zinc-950 shadow-sm dark:bg-slate-800 dark:text-white'
                        : 'text-zinc-600 dark:text-slate-400'
                    }`}
                  >
                    All Cards ({activeDeck?.cards.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudyFilter('due');
                      setCurrentIndex(0);
                      setIsFlipped(false);
                    }}
                    className={`min-h-9 rounded-md px-3 text-xs font-semibold ${
                      studyFilter === 'due'
                        ? 'bg-white text-zinc-950 shadow-sm dark:bg-slate-800 dark:text-white'
                        : 'text-zinc-600 dark:text-slate-400'
                    }`}
                  >
                    Due Today ({deckStats?.dueToday ?? 0})
                  </button>
                </div>
                <span className="font-mono text-xs font-semibold text-zinc-600 tabular-nums dark:text-slate-400">
                  {orderedCards.length > 0 ? `Card ${safeIdx + 1} / ${orderedCards.length}` : '0 cards'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleShuffle}
                  disabled={orderedCards.length <= 1}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                  Shuffle
                </button>
                <button
                  type="button"
                  onClick={handleRestartDeck}
                  disabled={orderedCards.length === 0}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Restart
                </button>
              </div>
            </div>

            {!currentCard ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/70">
                <p className="text-base font-bold text-zinc-900 dark:text-white">
                  {studyFilter === 'due'
                    ? 'All due flashcards reviewed for today!'
                    : 'This deck has no flashcards yet.'}
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                  {studyFilter === 'due'
                    ? 'Switch to All Cards to continue practicing or add new cards.'
                    : 'Switch to Create & Edit Cards to add questions and answers.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Interactive Flip Card */}
                <button
                  type="button"
                  onClick={() => setIsFlipped((f) => !f)}
                  aria-label={isFlipped ? 'Showing answer. Click or press Space to flip to question.' : 'Showing question. Click or press Space to reveal answer.'}
                  className="group relative block min-h-[260px] w-full cursor-pointer rounded-2xl border border-zinc-200 bg-white p-6 text-left shadow-sm transition-transform duration-200 focus-visible:outline-2 focus-visible:outline-blue-600 motion-reduce:transition-none sm:p-10 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-zinc-500 dark:text-slate-400">
                    <span>{isFlipped ? 'Answer' : 'Question'}</span>
                    <span>
                      Next due: {currentCard.dueDate} · Interval: {currentCard.intervalDays}d
                    </span>
                  </div>

                  <div className="my-6 flex min-h-[140px] items-center justify-center text-center">
                    <div
                      className={`max-w-2xl text-lg leading-relaxed sm:text-2xl ${
                        isFlipped
                          ? 'font-medium text-emerald-950 dark:text-emerald-100'
                          : 'font-bold text-zinc-950 dark:text-white'
                      }`}
                    >
                      {renderFormattedInline(isFlipped ? currentCard.back : currentCard.front)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-slate-400">
                    <span>
                      {currentCard.tags.length > 0 ? currentCard.tags.join(' · ') : activeDeck?.category}
                    </span>
                    <span className="font-semibold text-blue-700 dark:text-blue-400">
                      {isFlipped ? 'Tap or Space to view Question' : 'Tap or Space to reveal Answer'}
                    </span>
                  </div>
                </button>

                {/* Navigation & Spaced-Repetition Rating Controls */}
                <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrev}
                      disabled={orderedCards.length <= 1}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 sm:flex-initial dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsFlipped((f) => !f)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700 sm:flex-initial"
                    >
                      {isFlipped ? 'Show Question' : 'Flip Card'}
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      disabled={orderedCards.length <= 1}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 sm:flex-initial dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      Next
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'again', label: 'Again', sub: 'Today', cls: 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200' },
                        { id: 'hard', label: 'Hard', sub: '1d+', cls: 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200' },
                        { id: 'good', label: 'Good', sub: '1-6d', cls: 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200' },
                        { id: 'easy', label: 'Easy', sub: '4d+', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleRateCard(r.id)}
                        className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg border px-2 py-1 text-xs font-bold transition-colors ${r.cls}`}
                      >
                        <span>{r.label}</span>
                        <span className="text-[10px] font-medium opacity-80">{r.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Add/Edit Card Form */}
            <form
              onSubmit={handleSaveCard}
              className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                  {editingCardId ? 'Edit Flashcard' : 'Add Flashcard'}
                </h2>
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="min-h-8 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                >
                  Import CSV
                </button>
              </div>

              {cardError && (
                <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {cardError}
                </p>
              )}

              <div>
                <label htmlFor="fc-front" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Front (Question) — supports **bold**, *italic*, `code`
                </label>
                <textarea
                  id="fc-front"
                  rows={3}
                  value={cardFront}
                  onChange={(e) => setCardFront(e.target.value)}
                  placeholder="Enter question or prompt..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] p-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fc-back" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Back (Answer)
                </label>
                <textarea
                  id="fc-back"
                  rows={4}
                  value={cardBack}
                  onChange={(e) => setCardBack(e.target.value)}
                  placeholder="Enter answer or formula..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] p-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="fc-card-tags" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Card Tags (optional, comma-separated)
                </label>
                <input
                  id="fc-card-tags"
                  type="text"
                  value={cardTags}
                  onChange={(e) => setCardTags(e.target.value)}
                  placeholder="e.g. Chapter 3, Formula"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex gap-2">
                {editingCardId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCardId(null);
                      setCardFront('');
                      setCardBack('');
                      setCardTags('');
                    }}
                    className="min-h-[44px] rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {editingCardId ? 'Save Flashcard' : 'Add Card to Deck'}
                </button>
              </div>
            </form>

            {/* Cards List inside Active Deck */}
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                    {activeDeck?.name} ({activeDeck?.cards.length ?? 0} cards)
                  </h2>
                  {activeDeck?.description && (
                    <p className="text-xs text-zinc-500 dark:text-slate-400">{activeDeck.description}</p>
                  )}
                </div>

                {activeDeck && decks.length > 1 && (
                  !confirmDeleteDeck ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDeck(true)}
                      className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400"
                    >
                      Delete Deck
                    </button>
                  ) : (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const remaining = decks.filter((d) => d.id !== activeDeck.id);
                          setDecks(remaining);
                          setActiveDeckId(remaining[0]?.id ?? '');
                          setConfirmDeleteDeck(false);
                        }}
                        className="min-h-9 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDeck(false)}
                        className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  )
                )}
              </div>

              {!activeDeck || activeDeck.cards.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-500 dark:text-slate-400">
                  No cards in this deck yet. Add a card on the left or import CSV (Front, Back, Tags).
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {activeDeck.cards.map((card, idx) => (
                    <li
                      key={card.id}
                      className="rounded-xl border border-zinc-200 bg-[#FAFAF8] p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                            Card {idx + 1} · Due {card.dueDate}
                            {card.tags.length > 0 ? ` · ${card.tags.join(', ')}` : ''}
                          </p>
                          <p className="text-sm font-bold text-zinc-950 dark:text-white">
                            {renderFormattedInline(card.front)}
                          </p>
                          <p className="text-xs text-zinc-600 dark:text-slate-300">
                            {renderFormattedInline(card.back)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Edit card ${idx + 1}`}
                            onClick={() => {
                              setEditingCardId(card.id);
                              setCardFront(card.front);
                              setCardBack(card.back);
                              setCardTags(card.tags.join(', '));
                            }}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 hover:text-blue-700 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Duplicate card ${idx + 1}`}
                            onClick={() => handleDuplicateCard(card)}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-slate-800"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete card ${idx + 1}`}
                            onClick={() => handleDeleteCard(card.id)}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
