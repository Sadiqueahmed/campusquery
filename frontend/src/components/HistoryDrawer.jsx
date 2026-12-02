import React from 'react';
import { X, Clock, Trash2, ArrowUpRight, CheckCircle2, AlertTriangle, ShieldAlert, Code2 } from 'lucide-react';

export default function HistoryDrawer({ isOpen, onClose, history, onSelectQuery, onOpenSql, onClearHistory }) {
  if (!isOpen) return null;

  const formatTime = (isoString) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div className="relative w-full max-w-sm sm:max-w-md bg-white dark:bg-slate-900 shadow-2xl flex flex-col h-full border-l border-stone-200 dark:border-slate-800 z-10">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-stone-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Query Log</h2>
            {history.length > 0 && (
              <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-900">
                {history.length}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close history drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-12">
              <Clock className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-3" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No queries recorded yet</p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-[220px]">
                Natural-language searches and SQL workbench runs appear here.
              </p>
            </div>
          ) : (
            history.map((item) => {
              const isSqlEntry = item.question?.startsWith('SQL: ');
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (isSqlEntry && item.sql && onOpenSql) {
                      onOpenSql(item.sql);
                    } else {
                      onSelectQuery(item.question);
                    }
                    onClose();
                  }}
                  className="group p-3 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/50 dark:bg-slate-800/40 hover:bg-teal-50/50 dark:hover:bg-teal-950/25 hover:border-teal-300 dark:hover:border-teal-800 transition-all cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 group-hover:text-teal-700 dark:group-hover:text-teal-300">
                      {item.question}
                    </p>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-400 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-stone-200/70 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      {isSqlEntry && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded bg-stone-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                          <Code2 className="w-2.5 h-2.5" /> SQL
                        </span>
                      )}
                      {item.status === 'success' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          <span className="font-mono">{item.row_count} row{item.row_count !== 1 ? 's' : ''}</span>
                        </span>
                      )}
                      {item.status === 'refused' && (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <ShieldAlert className="w-3 h-3" />
                          <span>Refused</span>
                        </span>
                      )}
                      {item.status === 'error' && (
                        <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Error</span>
                        </span>
                      )}
                    </div>
                    <span className="font-mono">{formatTime(item.timestamp)}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {history.length > 0 && (
          <div className="p-3 border-t border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-900/60">
            <button
              onClick={onClearHistory}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg py-2 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear History
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
