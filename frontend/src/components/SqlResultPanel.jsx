import React, { useState, useMemo } from 'react';
import { ChevronDown, ChevronUp, Table as TableIcon, BarChart3 } from 'lucide-react';
import DataVisualization from './DataVisualization';

function formatColumnLabel(col) {
  return col
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function SqlResultPanel({ columns, rows, rowCount, defaultExpanded = false }) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [activeTab, setActiveTab] = useState('table'); // 'table' | 'chart'

  const hasNumericData = useMemo(() => {
    if (!rows || rows.length === 0 || !columns) return false;
    return columns.some((_, idx) => {
      let isNumeric = true;
      let hasData = false;
      for (let r = 0; r < Math.min(rows.length, 10); r++) {
        const val = rows[r][idx];
        if (val !== null && val !== undefined && val !== '') {
          hasData = true;
          if (typeof val !== 'number' && isNaN(Number(val))) {
            isNumeric = false;
            break;
          }
        }
      }
      return hasData && isNumeric;
    });
  }, [columns, rows]);

  if (!columns || columns.length === 0 || !rows || rows.length === 0) {
    return null;
  }

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex items-center justify-between w-full px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
        aria-expanded={expanded}
        aria-label="Toggle data table and chart"
      >
        <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <TableIcon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>View Results Table{hasNumericData ? ' & Chart' : ''}</span>
        </span>
        <div className="flex items-center gap-2">
          {rowCount > 0 && (
            <span className="bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 text-[11px] font-medium px-2 py-0.5 rounded-full border border-teal-200/80 dark:border-teal-900">
              {rowCount} record{rowCount !== 1 ? 's' : ''}
            </span>
          )}
          {expanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-slate-200 dark:border-slate-800">
          {hasNumericData && (
            <div className="flex items-center gap-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('table')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                  activeTab === 'table'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('chart')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                  activeTab === 'chart'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Chart</span>
              </button>
            </div>
          )}

          {activeTab === 'chart' && hasNumericData ? (
            <DataVisualization columns={columns} rows={rows} />
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 sticky top-0 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    {columns.map((col, ci) => (
                      <th key={`${col}-${ci}`} className="px-3.5 py-2 text-left font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatColumnLabel(col)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((row, ri) => (
                    <tr key={ri} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-3.5 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {cell ?? <span className="text-slate-400 italic">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
