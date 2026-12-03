import React, { useState } from 'react';
import { Play, Download, Trash2, AlertCircle, Clock, Loader2 } from 'lucide-react';
import { runSql, exportCsv } from '../api';
import SqlResultPanel from './SqlResultPanel';

const PRESET_QUERIES = [
  {
    label: 'Avg Marks by Course',
    sql:
      'SELECT c.course_code, c.course_name, ROUND(AVG(e.marks), 1) AS avg_marks, COUNT(*) AS enrolled\n' +
      'FROM enrollments e\n' +
      'JOIN courses c ON e.course_id = c.id\n' +
      'GROUP BY c.id\n' +
      'ORDER BY avg_marks DESC',
  },
  {
    label: 'Department Standings',
    sql:
      'SELECT s.department, COUNT(DISTINCT s.id) AS students, ROUND(AVG(e.marks), 1) AS avg_marks\n' +
      'FROM students s\n' +
      'JOIN enrollments e ON s.id = e.student_id\n' +
      'GROUP BY s.department\n' +
      'ORDER BY avg_marks DESC',
  },
  {
    label: 'Honor Roll (>= 85)',
    sql:
      'SELECT s.roll_number, s.name AS student_name, c.course_name, e.marks, e.grade\n' +
      'FROM enrollments e\n' +
      'JOIN students s ON e.student_id = s.id\n' +
      'JOIN courses c ON e.course_id = c.id\n' +
      'WHERE e.marks >= 85\n' +
      'ORDER BY e.marks DESC',
  },
  {
    label: 'Needs Support (< 60)',
    sql:
      'SELECT s.roll_number, s.name AS student_name, s.department, c.course_name, e.marks, e.grade\n' +
      'FROM enrollments e\n' +
      'JOIN students s ON e.student_id = s.id\n' +
      'JOIN courses c ON e.course_id = c.id\n' +
      'WHERE e.marks < 60\n' +
      'ORDER BY e.marks ASC',
  },
];

export default function SqlWorkbench({ sql, onSqlChange, onQueryExecuted }) {
  const [loading, setLoading] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleRun = async (queryOverride) => {
    const targetSql = (typeof queryOverride === 'string' ? queryOverride : sql).trim();
    if (!targetSql || loading) return;

    setLoading(true);
    setError('');
    try {
      const data = await runSql(targetSql);
      setResult(data);
      if (onQueryExecuted) onQueryExecuted();
    } catch (err) {
      setError(err.message || 'Query execution failed.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleRun();
    }
  };

  const handleDownloadCsv = async () => {
    if (!result?.sql) return;
    setCsvLoading(true);
    try {
      const blob = await exportCsv(result.sql);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'workbench_results.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError('CSV export failed: ' + err.message);
    } finally {
      setCsvLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-stone-50 dark:bg-slate-950 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* Preset Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
          Presets:
        </span>
        {PRESET_QUERIES.map((preset) => (
          <button
            key={preset.label}
            onClick={() => {
              onSqlChange(preset.sql);
              handleRun(preset.sql);
            }}
            className="text-xs px-2.5 py-1 rounded-md border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Editor Card */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-4 py-2 border-b border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950/60 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            SQLite Read-Only Editor
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            SELECT / WITH queries only · ⌘↵ to run
          </span>
        </div>
        <textarea
          value={sql}
          onChange={(e) => onSqlChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={6}
          spellCheck={false}
          placeholder="SELECT * FROM students ORDER BY roll_number ASC;"
          className="w-full p-4 font-mono text-xs bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none resize-y"
        />
        <div className="px-4 py-2.5 border-t border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleRun()}
              disabled={!sql.trim() || loading}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium disabled:opacity-40 transition-colors"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>Run Query</span>
            </button>
            <button
              onClick={() => {
                onSqlChange('');
                setError('');
                setResult(null);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-400 hover:bg-stone-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {result && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <Clock className="w-3 h-3" />
                {result.duration_ms} ms
              </span>
            )}
            {result?.csv_available && (
              <button
                onClick={handleDownloadCsv}
                disabled={csvLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
              >
                {csvLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-start gap-2 p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Result Panel */}
      {result && (
        <SqlResultPanel
          sql={result.sql}
          columns={result.columns}
          rows={result.rows}
          rowCount={result.row_count}
          defaultExpanded={true}
        />
      )}
    </div>
  );
}
