import React, { useState, useMemo } from 'react';
import { ChevronDown, ChevronUp, Copy, Check, Table as TableIcon, BarChart3, Code2 } from 'lucide-react';
import DataVisualization from './DataVisualization';

/** Simple keyword highlighter for SQL display */
function highlightSql(sql) {
  const keywords = /\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|AND|OR|NOT|IN|LIKE|AS|ORDER|BY|GROUP|HAVING|LIMIT|DISTINCT|COUNT|AVG|SUM|MIN|MAX|ROUND|WITH|CASE|WHEN|THEN|ELSE|END|BETWEEN|IS|NULL|ASC|DESC|UNION|ALL|EXISTS|CAST|COALESCE)\b/gi;
  const parts = sql.split(/((?:'[^']*')|(?:\b(?:SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|AND|OR|NOT|IN|LIKE|AS|ORDER|BY|GROUP|HAVING|LIMIT|DISTINCT|COUNT|AVG|SUM|MIN|MAX|ROUND|WITH|CASE|WHEN|THEN|ELSE|END|BETWEEN|IS|NULL|ASC|DESC|UNION|ALL|EXISTS|CAST|COALESCE)\b))/gi);

  return parts.map((part, i) => {
    if (!part) return null;
    if (part.startsWith("'") && part.endsWith("'")) {
      return <span key={i} className="text-emerald-700 dark:text-emerald-400">{part}</span>;
    }
    if (keywords.test(part)) {
      keywords.lastIndex = 0;
      return <span key={i} className="text-teal-700 dark:text-teal-400 font-semibold">{part.toUpperCase()}</span>;
    }
    return <span key={i}>{part}</span>;
  });
}

export default function SqlResultPanel({ sql, columns, rows, rowCount, defaultExpanded = false }) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState('table'); // 'table' | 'chart' | 'sql'

  const hasNumericData = useMemo(() => {
    if (!rows || rows.length === 0 || !columns) return false;
    return rows.some((row) =>
      row.some((val) => val !== null && val !== undefined && val !== '' && !isNaN(Number(val)) && typeof val !== 'boolean')
    );
  }, [columns, rows]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center justify-between w-full px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-stone-50 dark:hover:bg-slate-800/60 transition-colors"
        aria-expanded={expanded}
        aria-label="Toggle SQL and results drawer"
      >
        <span className="font-semibold text-slate-800 dark:text-slate-200">Query Results &amp; SQL</span>
        <div className="flex items-center gap-2">
          {hasNumericData && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 rounded-full border border-teal-200 dark:border-teal-900">
              <BarChart3 className="w-3 h-3" /> Chart
            </span>
          )}
          {rowCount > 0 && (
            <span className="bg-stone-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[11px] px-2 py-0.5 rounded-full border border-stone-200 dark:border-slate-700">
              {rowCount} row{rowCount !== 1 ? 's' : ''}
            </span>
          )}
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-stone-200 dark:border-slate-800">
          {/* Sub-navigation tabs */}
          <div className="flex items-center justify-between px-3 py-1.5 bg-stone-50 dark:bg-slate-950 border-b border-stone-200 dark:border-slate-800">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setActiveTab('table')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                  activeTab === 'table'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>

              {hasNumericData && (
                <button
                  onClick={() => setActiveTab('chart')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                    activeTab === 'chart'
                      ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Chart</span>
                </button>
              )}

              <button
                onClick={() => setActiveTab('sql')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                  activeTab === 'sql'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>SQL</span>
              </button>
            </div>

            {activeTab === 'sql' && (
              <button
                onClick={handleCopy}
                className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-md px-2 py-0.5 transition-colors shadow-xs"
                aria-label="Copy SQL"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
          </div>

          {activeTab === 'chart' && (
            <DataVisualization columns={columns} rows={rows} />
          )}

          {activeTab === 'sql' && (
            <div className="relative px-4 py-3 bg-stone-50 dark:bg-slate-950">
              <pre className="text-xs font-mono whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                {highlightSql(sql)}
              </pre>
            </div>
          )}

          {activeTab === 'table' && (
            <>
              {columns.length > 0 && rows.length > 0 ? (
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-stone-100 dark:bg-slate-800 sticky top-0">
                      <tr>
                        {columns.map((col) => (
                          <th key={col} className="px-3 py-2 text-left font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
                      {rows.map((row, ri) => (
                        <tr key={ri} className="hover:bg-stone-50 dark:hover:bg-slate-800/50">
                          {row.map((cell, ci) => (
                            <td key={ci} className="px-3 py-1.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {cell ?? <span className="text-slate-400 italic">null</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 text-center text-xs text-slate-500">No rows returned.</div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
