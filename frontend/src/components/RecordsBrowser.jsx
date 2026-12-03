import React, { useState, useEffect, useCallback } from 'react';
import { Search, Download, Code2, RotateCcw, Users, BookOpen, ClipboardList, Loader2 } from 'lucide-react';
import { fetchRecords } from '../api';

const TABS = [
  { id: 'students', label: 'Students', icon: Users },
  { id: 'courses', label: 'Courses', icon: BookOpen },
  { id: 'enrollments', label: 'Enrollments', icon: ClipboardList },
];

function gradeBadgeClass(grade) {
  switch (grade) {
    case 'A+':
    case 'A':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
    case 'B+':
    case 'B':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800';
    case 'C':
    case 'D':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    case 'F':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-stone-100 text-slate-700 border-stone-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function downloadVisibleCsv(filename, columns, rows) {
  const escapeCell = (val) => {
    let str = val === null || val === undefined ? '' : String(val);
    if (str && ['=', '+', '-', '@'].includes(str[0])) {
      str = "'" + str;
    }
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    columns.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function RecordsBrowser({
  activeTable,
  onTableChange,
  departments = [],
  semesters = [],
  onOpenInSql,
}) {
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [semester, setSemester] = useState('');
  const [data, setData] = useState({ columns: [], rows: [], row_count: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchRecords(activeTable, {
        search,
        department,
        semester: activeTable === 'enrollments' ? semester : '',
      });
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load records.');
    } finally {
      setLoading(false);
    }
  }, [activeTable, search, department, semester]);

  useEffect(() => {
    const timer = setTimeout(load, 150);
    return () => clearTimeout(timer);
  }, [load]);

  const handleRowDrilldown = (row) => {
    const colIndex = (name) => data.columns.indexOf(name);
    if (activeTable === 'students') {
      const roll = row[colIndex('roll_number')];
      if (roll) {
        onTableChange('enrollments');
        setDepartment('');
        setSemester('');
        setSearch(roll);
      }
    } else if (activeTable === 'courses') {
      const code = row[colIndex('course_code')];
      if (code) {
        onTableChange('enrollments');
        setDepartment('');
        setSemester('');
        setSearch(code);
      }
    }
  };

  const resetFilters = () => {
    setSearch('');
    setDepartment('');
    setSemester('');
  };

  const hasFilters = Boolean(search || department || (activeTable === 'enrollments' && semester));

  const starterSqlForTable = () => {
    if (activeTable === 'students') {
      return 'SELECT roll_number, name, email, department, year, enrollment_date\nFROM students\nORDER BY roll_number ASC';
    }
    if (activeTable === 'courses') {
      return 'SELECT course_code, course_name, department, credits, instructor\nFROM courses\nORDER BY course_code ASC';
    }
    return (
      'SELECT s.roll_number, s.name AS student_name, c.course_code, c.course_name, e.semester, e.marks, e.grade\n' +
      'FROM enrollments e\n' +
      'JOIN students s ON e.student_id = s.id\n' +
      'JOIN courses c ON e.course_id = c.id\n' +
      'ORDER BY e.semester DESC, s.roll_number ASC'
    );
  };

  return (
    <div className="flex flex-col h-full bg-stone-50 dark:bg-slate-950">
      {/* Toolbar */}
      <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-slate-900 border-b border-stone-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Table selector pills */}
          <div className="inline-flex rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-100/70 dark:bg-slate-950 p-0.5">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTable === id;
              return (
                <button
                  key={id}
                  onClick={() => onTableChange(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenInSql(starterSqlForTable())}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Open in SQL</span>
            </button>
            <button
              onClick={() => downloadVisibleCsv(`${activeTable}.csv`, data.columns, data.rows)}
              disabled={data.rows.length === 0}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium disabled:opacity-40 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Filter ${activeTable} by name, code, roll number...`}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-teal-600 dark:focus:border-teal-500"
            />
          </div>

          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-600"
            aria-label="Filter by department"
          >
            <option value="">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          {activeTable === 'enrollments' && (
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-600"
              aria-label="Filter by semester"
            >
              <option value="">All Semesters</option>
              {semesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          )}

          {hasFilters && (
            <button
              onClick={resetFilters}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Data table */}
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        {error ? (
          <div className="p-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        ) : loading && data.rows.length === 0 ? (
          <div className="flex items-center justify-center h-48 text-xs text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
            <span>Loading {activeTable}...</span>
          </div>
        ) : (
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-stone-100/80 dark:bg-slate-800/80 border-b border-stone-200 dark:border-slate-800">
                  <tr>
                    {data.columns.map((col) => (
                      <th
                        key={col}
                        className="px-3.5 py-2.5 text-left font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-[11px] whitespace-nowrap"
                      >
                        {col.replace(/_/g, ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-slate-800/80">
                  {data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(data.columns.length, 1)} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                        No matching records found.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((row, ri) => {
                      const clickable = activeTable === 'students' || activeTable === 'courses';
                      return (
                        <tr
                          key={ri}
                          onClick={clickable ? () => handleRowDrilldown(row) : undefined}
                          title={clickable ? 'Click to view enrollments' : undefined}
                          className={`transition-colors ${
                            clickable
                              ? 'hover:bg-teal-50/60 dark:hover:bg-teal-950/20 cursor-pointer'
                              : 'hover:bg-stone-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          {row.map((cell, ci) => {
                            const colName = data.columns[ci];
                            if (colName === 'grade') {
                              return (
                                <td key={ci} className="px-3.5 py-2 whitespace-nowrap">
                                  <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold font-mono ${gradeBadgeClass(cell)}`}>
                                    {cell}
                                  </span>
                                </td>
                              );
                            }
                            if (colName === 'roll_number' || colName === 'course_code') {
                              return (
                                <td key={ci} className="px-3.5 py-2 whitespace-nowrap font-mono font-medium text-teal-700 dark:text-teal-400">
                                  {cell}
                                </td>
                              );
                            }
                            if (colName === 'marks' || colName === 'year' || colName === 'credits' || colName === 'id') {
                              return (
                                <td key={ci} className="px-3.5 py-2 whitespace-nowrap font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {cell}
                                </td>
                              );
                            }
                            return (
                              <td key={ci} className="px-3.5 py-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                                {cell ?? <span className="text-slate-400 italic">null</span>}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-3.5 py-2 border-t border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-900/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Showing <strong className="font-mono text-slate-700 dark:text-slate-200">{data.row_count}</strong> record{data.row_count !== 1 ? 's' : ''}
              </span>
              {(activeTable === 'students' || activeTable === 'courses') && (
                <span>Click any row to view its enrollments</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
