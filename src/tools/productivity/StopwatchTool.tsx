import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Flag, Pause, Play, RotateCcw } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatStopwatchMs } from '../../services/productivity/productivityService';
import { createCsvBlob, serializeCsv } from '../../services/data/csvCoreService';
import { downloadBlob } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';

interface LapRecord {
  index: number;
  lapMs: number;
  totalMs: number;
}

export const StopwatchTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<LapRecord[]>([]);

  const baseElapsedRef = useRef(0);
  const startPerfRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const getCurrentElapsed = useCallback(() => {
    if (!running) return baseElapsedRef.current;
    return baseElapsedRef.current + (performance.now() - startPerfRef.current);
  }, [running]);

  useEffect(() => {
    if (!running) return;
    let active = true;

    const tick = () => {
      if (!active) return;
      setElapsedMs(baseElapsedRef.current + (performance.now() - startPerfRef.current));
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      active = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [running]);

  const handleStartPause = useCallback(() => {
    if (running) {
      const nowElapsed = baseElapsedRef.current + (performance.now() - startPerfRef.current);
      baseElapsedRef.current = nowElapsed;
      setElapsedMs(nowElapsed);
      setRunning(false);
    } else {
      startPerfRef.current = performance.now();
      setRunning(true);
    }
  }, [running]);

  const handleLap = useCallback(() => {
    const total = getCurrentElapsed();
    if (total <= 0) return;
    setLaps((prev) => {
      const prevTotal = prev.length > 0 ? prev[0].totalMs : 0;
      const lapMs = Math.max(0, total - prevTotal);
      return [{ index: prev.length + 1, lapMs, totalMs: total }, ...prev];
    });
  }, [getCurrentElapsed]);

  const handleReset = useCallback(() => {
    setRunning(false);
    baseElapsedRef.current = 0;
    startPerfRef.current = 0;
    setElapsedMs(0);
    setLaps([]);
  }, []);

  // Keyboard shortcuts when not focused inside form inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleStartPause();
      } else if (e.key.toLowerCase() === 'l' && running) {
        e.preventDefault();
        handleLap();
      } else if (e.key.toLowerCase() === 'r' && !running) {
        e.preventDefault();
        handleReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStartPause, handleLap, handleReset, running]);

  const handleExportCsv = () => {
    if (laps.length === 0) return;
    const chronological = [...laps].reverse();
    const rows = chronological.map((lap) => [
      String(lap.index),
      formatStopwatchMs(lap.lapMs),
      formatStopwatchMs(lap.totalMs),
      String(Math.round(lap.lapMs)),
      String(Math.round(lap.totalMs)),
    ]);
    const csv = serializeCsv(
      ['Lap #', 'Lap Split', 'Total Elapsed', 'Lap Milliseconds', 'Total Milliseconds'],
      rows,
    );
    downloadBlob(createCsvBlob(csv), 'tuttotools-stopwatch-laps.csv');
  };

  const fastestLapMs =
    laps.length >= 2 ? Math.min(...laps.map((l) => l.lapMs)) : null;
  const slowestLapMs =
    laps.length >= 2 ? Math.max(...laps.map((l) => l.lapMs)) : null;

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10 text-center space-y-6">
          <div
            aria-live="off"
            className="text-4xl sm:text-6xl font-mono font-bold tracking-tight text-slate-900 dark:text-white tabular-nums"
          >
            {formatStopwatchMs(elapsedMs)}
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleStartPause}
              className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white transition-colors ${
                running
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? 'Pause' : elapsedMs > 0 ? 'Resume' : 'Start'}
            </button>

            <button
              type="button"
              disabled={!running && elapsedMs === 0}
              onClick={handleLap}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-800 dark:text-slate-100 px-5 py-3 text-sm font-semibold transition-colors"
            >
              <Flag className="w-4 h-4" />
              Lap
            </button>

            <button
              type="button"
              disabled={elapsedMs === 0 && laps.length === 0}
              onClick={handleReset}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 px-5 py-3 text-sm font-semibold transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Keyboard shortcuts: <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">Space</kbd> Start/Pause ·{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">L</kbd> Lap ·{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">R</kbd> Reset (when paused)
          </p>
        </div>

        {/* Lap History Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recorded Laps ({laps.length})
            </h3>
            <button
              type="button"
              disabled={laps.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export Laps CSV
            </button>
          </div>

          {laps.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Click <strong>Lap</strong> while running to record split times.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="text-left font-semibold px-3 py-2">Lap</th>
                    <th className="text-right font-semibold px-3 py-2">Split Time</th>
                    <th className="text-right font-semibold px-3 py-2">Total Elapsed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {laps.map((lap) => {
                    const isFastest = fastestLapMs !== null && lap.lapMs === fastestLapMs;
                    const isSlowest = slowestLapMs !== null && lap.lapMs === slowestLapMs;
                    return (
                      <tr key={lap.index} className="bg-white dark:bg-slate-900">
                        <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                          Lap #{lap.index}
                          {isFastest && (
                            <span className="ml-2 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Fastest
                            </span>
                          )}
                          {isSlowest && (
                            <span className="ml-2 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              Slowest
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-900 dark:text-white">
                          {formatStopwatchMs(lap.lapMs)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-400">
                          {formatStopwatchMs(lap.totalMs)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default StopwatchTool;
