import { ArrowRight, Clock3, Search, Star, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORY_MAP } from '../../categories/categories';
import { useFavoriteTools } from '../../hooks/useFavoriteTools';
import { useRecentTools } from '../../hooks/useRecentTools';
import { getStatusLabel, searchTools, TOTAL_TOOLS_COUNT } from '../../registry/toolRegistry';
import { ToolIcon } from '../ui/ToolIcon';

interface SearchBoxProps {
  placeholder?: string;
  initialQuery?: string;
  size?: 'md' | 'lg';
  autoFocus?: boolean;
  /** Disable empty-query dropdown when embedded inside SearchModal which already renders Favorites & Recent. */
  showQuickAccessDropdown?: boolean;
  onSelectComplete?: () => void;
}

const SUGGESTED_QUERIES = [
  'PDF Merger',
  'Image Compressor',
  'UPI QR',
  'JSON Formatter',
  'GST Invoice',
  'Passport Photo',
];

export function SearchBox({
  placeholder = `Search ${TOTAL_TOOLS_COUNT} tools (e.g., PDF, JSON, resize, EMI)...`,
  initialQuery = '',
  size = 'lg',
  autoFocus = false,
  showQuickAccessDropdown = true,
  onSelectComplete,
}: SearchBoxProps) {
  const [query, setQuery] = useState(initialQuery);
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const navigate = useNavigate();
  const { favoriteTools } = useFavoriteTools();
  const { recentTools } = useRecentTools();

  if (initialQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialQuery);
    setQuery(initialQuery);
  }

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const trimmedQuery = query.trim();

  const suggestions = useMemo(() => {
    if (!trimmedQuery) return [];
    return searchTools(trimmedQuery, { limit: 7 });
  }, [trimmedQuery]);

  const quickTools = useMemo(() => {
    if (trimmedQuery) return [];
    const seen = new Set<string>();
    const combined = [...favoriteTools.slice(0, 3), ...recentTools.slice(0, 3)].filter((tool) => {
      if (seen.has(tool.id)) return false;
      seen.add(tool.id);
      return true;
    });
    return combined.slice(0, 4);
  }, [trimmedQuery, favoriteTools, recentTools]);

  const hasDropdownContent =
    isOpen && (trimmedQuery.length > 0 || (showQuickAccessDropdown && quickTools.length > 0));

  const handleSubmit = (searchValue: string) => {
    const trimmed = searchValue.trim();
    setIsOpen(false);
    if (trimmed) {
      navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/tools');
    }
    onSelectComplete?.();
  };

  const handleSelectTool = (slug: string) => {
    setIsOpen(false);
    navigate(`/tools/${slug}`);
    onSelectComplete?.();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    const activeList = trimmedQuery.length > 0 ? suggestions : quickTools;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (activeList.length > 0) {
        setActiveIndex((prev) => (prev + 1) % activeList.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (activeList.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? activeList.length - 1 : prev - 1));
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (isOpen && activeIndex >= 0 && activeList[activeIndex]) {
        handleSelectTool(activeList[activeIndex].slug);
      } else {
        handleSubmit(query);
      }
    } else if (event.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const inputHeightClass =
    size === 'lg'
      ? 'h-13 sm:h-14 pl-10 sm:pl-12 pr-24 sm:pr-28 text-base'
      : 'h-11 pl-10 pr-24 text-base sm:text-sm';

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <div className="relative">
        <Search
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 ${
            size === 'lg' ? 'left-3.5 sm:left-4 h-4 w-4 sm:h-5 sm:w-5' : 'left-3.5 h-4 w-4'
          }`}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={hasDropdownContent}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeIndex >= 0 && (trimmedQuery ? suggestions[activeIndex] : quickTools[activeIndex])
              ? `${listboxId}-option-${activeIndex}`
              : undefined
          }
          aria-label="Search TuttoTools tools"
          autoFocus={autoFocus}
          data-autofocus={autoFocus ? 'true' : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full rounded-xl border border-slate-300/90 bg-white text-slate-900 placeholder:text-slate-500 transition-all focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-[#0C162B] dark:text-slate-100 dark:placeholder:text-slate-400 dark:shadow-none dark:focus:border-blue-400 dark:focus:ring-blue-400/15 ${
            size === 'lg'
              ? 'shadow-[0_2px_6px_rgba(15,23,42,0.05),0_12px_28px_-14px_rgba(37,99,235,0.28)]'
              : 'shadow-2xs'
          } ${inputHeightClass}`}
        />

        <div className="absolute top-1/2 right-1.5 sm:right-2 flex -translate-y-1/2 items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveIndex(-1);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSubmit(query)}
            className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-3 sm:px-4 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Search
          </button>
        </div>
      </div>

      {/* Screen-reader live result summary */}
      <span className="sr-only" role="status" aria-live="polite">
        {isOpen && trimmedQuery.length > 0
          ? suggestions.length > 0
            ? `${suggestions.length} matching ${suggestions.length === 1 ? 'tool' : 'tools'} found for ${trimmedQuery}`
            : `No tools found for ${trimmedQuery}`
          : ''}
      </span>

      {hasDropdownContent && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Tool search suggestions"
          className="absolute right-0 left-0 z-40 mt-2 max-h-[55dvh] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          {trimmedQuery.length === 0 ? (
            <div className="p-2">
              <p className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                Quick Access — Saved &amp; Recent
              </p>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {quickTools.map((tool, index) => {
                  const category = CATEGORY_MAP[tool.category];
                  const isActive = index === activeIndex;
                  const isFav = favoriteTools.some((f) => f.id === tool.id);
                  return (
                    <li
                      key={tool.id}
                      id={`${listboxId}-option-${index}`}
                      role="option"
                      aria-selected={isActive}
                    >
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => handleSelectTool(tool.slug)}
                        className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                          isActive
                            ? 'bg-blue-50 dark:bg-blue-950/60'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${category.accentClass}`}
                          >
                            <ToolIcon name={tool.iconName} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {tool.name}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {category.shortName}
                            </p>
                          </div>
                        </div>
                        {isFav ? (
                          <Star
                            className="h-3.5 w-3.5 shrink-0 text-amber-500"
                            fill="currentColor"
                            aria-hidden="true"
                          />
                        ) : (
                          <Clock3
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : suggestions.length > 0 ? (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {suggestions.map((tool, index) => {
                  const category = CATEGORY_MAP[tool.category];
                  const isActive = index === activeIndex;
                  return (
                    <li
                      key={tool.id}
                      id={`${listboxId}-option-${index}`}
                      role="option"
                      aria-selected={isActive}
                    >
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => handleSelectTool(tool.slug)}
                        className={`flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          isActive
                            ? 'bg-blue-50 dark:bg-blue-950/60'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${category.accentClass}`}
                          >
                            <ToolIcon name={tool.iconName} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {tool.name}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {category.name} · {getStatusLabel(tool.status)}
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                onClick={() => handleSubmit(query)}
                className="flex min-h-11 w-full items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-[#070E1D] dark:text-blue-400 dark:hover:bg-slate-800"
              >
                <span className="truncate">View all search results for &ldquo;{trimmedQuery}&rdquo;</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="p-5 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No matching tools found for &ldquo;{trimmedQuery}&rdquo;
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Try a broader keyword or explore one of these popular tools:
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {SUGGESTED_QUERIES.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setQuery(suggestion);
                      setActiveIndex(-1);
                    }}
                    className="min-h-9 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-500"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
