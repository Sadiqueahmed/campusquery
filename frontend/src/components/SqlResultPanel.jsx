import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Code2, Download, Loader2 } from 'lucide-react';
import { exportCsv } from '../api';

function formatColumnLabel(col) {
  return col
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function SqlResultPanel({
  columns,
  rows,
  rowCount,
  sql,
  csvAvailable = false,
  defaultExpanded = true,
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showSql, setShowSql] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvError, setCsvError] = useState('');

  if (!columns || columns.length === 0 || !rows || rows.length === 0) {
    return null;
  }

  const handleDownloadCsv = async () => {
    if (!sql || csvLoading) return;
    setCsvLoading(true);
    setCsvError('');
    try {
      const blob = await exportCsv(sql);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'campusquery_results.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setCsvError(err.message || 'CSV download failed.');
    } finally {
      setCsvLoading(false);
    }
  };

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-slate-50/80 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white"
          aria-expanded={expanded}
          aria-label="Toggle results table"
        >
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          )}
          <span>Results</span>
          <span className="text-slate-400 dark:text-slate-500 font-normal">
            ({rowCount} {rowCount === 1 ? 'row' : 'rows'})
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          {sql && (
            <button
              type="button"
              onClick={() => setShowSql((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors ${
                showSql
                  ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              aria-expanded={showSql}
              title="Inspect generated SQL"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>SQL</span>
            </button>
          )}

          {csvAvailable && rowCount > 0 && sql && (
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={csvLoading}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-500/60 hover:text-teal-700 dark:hover:text-teal-300 font-medium disabled:opacity-50 transition-colors"
              aria-label="Download results as CSV"
            >
              {csvLoading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Download className="w-3 h-3" />
              )}
              <span>Download CSV</span>
            </button>
          )}
        </div>
      </div>

      {csvError && (
        <div className="px-3.5 py-1.5 text-xs text-red-600 dark:text-red-400 bg-red-50/70 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900/50">
          {csvError}
        </div>
      )}

      {showSql && sql && (
        <pre className="px-3.5 py-2.5 text-xs font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 overflow-x-auto whitespace-pre-wrap">
          {sql}
        </pre>
      )}

      {expanded && (
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 sticky top-0 border-b border-slate-200 dark:border-slate-800">
              <tr>
                {columns.map((col, ci) => (
                  <th
                    key={`${col}-${ci}`}
                    className="px-3.5 py-2 text-left font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                  >
                    {formatColumnLabel(col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-3.5 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums"
                    >
                      {cell ?? <span className="text-slate-400">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
