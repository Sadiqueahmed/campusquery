import React, { useState } from 'react';
import { Download, Loader2, AlertTriangle, ShieldAlert, Code2 } from 'lucide-react';
import SqlResultPanel from './SqlResultPanel';
import { exportCsv } from '../api';

export default function ChatMessage({ message, onOpenInSql }) {
  const [csvLoading, setCsvLoading] = useState(false);

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="bg-slate-800 dark:bg-teal-900/60 border border-slate-700 dark:border-teal-800 text-white rounded-xl px-4 py-2.5 max-w-[82%] shadow-xs">
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  const { answer, sql, columns, rows, row_count, csv_available, error } = message;

  const handleDownloadCsv = async () => {
    if (!sql) return;
    setCsvLoading(true);
    try {
      const blob = await exportCsv(sql);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'query_results.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('CSV download failed: ' + err.message);
    } finally {
      setCsvLoading(false);
    }
  };

  const isRefusal = error?.code === 'cannot_answer';
  const isBlocked = error?.code === 'blocked_unsafe_sql';
  const isServerError = error && !isRefusal && !isBlocked;

  return (
    <div className="space-y-2 max-w-[92%]">
      <div
        className={`rounded-xl px-4 py-3 shadow-xs ${
          isBlocked
            ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60'
            : isRefusal
            ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60'
            : isServerError
            ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60'
            : 'bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800'
        }`}
      >
        {(isBlocked || isRefusal) && (
          <div className="flex items-center gap-1.5 mb-1.5">
            {isBlocked ? (
              <>
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span className="text-xs font-semibold text-red-700 dark:text-red-400">Blocked query</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Out of scope</span>
              </>
            )}
          </div>
        )}
        {isServerError && (
          <div className="flex items-center gap-1.5 mb-1.5">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
            <span className="text-xs font-semibold text-red-700 dark:text-red-400">Error</span>
          </div>
        )}
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-800 dark:text-slate-200">{answer}</p>
      </div>

      {sql && (
        <SqlResultPanel sql={sql} columns={columns} rows={rows} rowCount={row_count} />
      )}

      {(sql || (csv_available && row_count > 0)) && (
        <div className="flex flex-wrap items-center gap-2">
          {csv_available && row_count > 0 && (
            <button
              onClick={handleDownloadCsv}
              disabled={csvLoading}
              className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-50 transition-colors shadow-xs"
              aria-label="Download results as CSV"
            >
              {csvLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>Download CSV</span>
            </button>
          )}
          {sql && onOpenInSql && (
            <button
              onClick={() => onOpenInSql(sql)}
              className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Edit in SQL Workbench</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
