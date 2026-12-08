import React, { useEffect } from 'react';
import { X, Clock, Trash2 } from 'lucide-react';

export default function HistoryDrawer({ isOpen, onClose, history, onSelectQuery, onClearHistory, error }) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const formatTime = (isoString) => {
    try {
      return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Query history">
      <div className="fixed inset-0 bg-black/30" onClick={onClose} aria-hidden="true" />

      <div className="relative w-full max-w-sm bg-white dark:bg-slate-900 shadow-xl flex flex-col h-full border-l border-slate-200 dark:border-slate-800 z-10">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">History</h2>
            {history.length > 0 && (
              <span className="text-xs text-slate-400 dark:text-slate-500">({history.length})</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close history drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-12 px-4">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No saved queries yet</p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                Recent questions appear here so you can re-run them.
              </p>
            </div>
          ) : (
            history.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  onSelectQuery(item.question);
                  onClose();
                }}
                className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-teal-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                  {item.question}
                </p>
                <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {item.status === 'success'
                      ? `${item.row_count} row${item.row_count !== 1 ? 's' : ''}`
                      : item.status === 'refused'
                      ? 'Out of scope'
                      : 'Error'}
                  </span>
                  <span>{formatTime(item.timestamp)}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {history.length > 0 && (
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            {error && <p className="text-xs text-red-600 dark:text-red-400 text-center">{error}</p>}
            <button
              type="button"
              onClick={onClearHistory}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg py-2 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear history</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
