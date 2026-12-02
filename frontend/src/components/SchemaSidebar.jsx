import React, { useState } from 'react';
import { Database, ChevronRight, ChevronDown, Table2, KeyRound, Link2 } from 'lucide-react';

export default function SchemaSidebar({ schema, activeMode, onSelectTable, onInsertToken }) {
  const [openTables, setOpenTables] = useState({
    students: true,
    courses: true,
    enrollments: true,
  });

  const toggleTable = (name) => {
    setOpenTables((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  if (!schema || !schema.tables) {
    return (
      <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
        Loading schema...
      </div>
    );
  }

  return (
    <aside className="w-64 flex-shrink-0 border-r border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Schema Explorer
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">SQLite</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {schema.tables.map((table) => {
          const isOpen = !!openTables[table.name];
          return (
            <div key={table.name} className="rounded-lg border border-stone-200 dark:border-slate-800 overflow-hidden bg-stone-50/60 dark:bg-slate-950/40">
              <div className="flex items-center justify-between px-2.5 py-2 bg-stone-100/70 dark:bg-slate-800/60">
                <button
                  onClick={() => toggleTable(table.name)}
                  className="flex items-center gap-1.5 text-left text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                >
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <Table2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span className="font-mono">{table.name}</span>
                </button>
                <button
                  onClick={() => onSelectTable(table.name)}
                  className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                  title={activeMode === 'sql' ? `Query ${table.name}` : `Browse ${table.name}`}
                >
                  {table.row_count}
                </button>
              </div>

              {isOpen && (
                <ul className="divide-y divide-stone-200/60 dark:divide-slate-800/60">
                  {table.columns.map((col) => (
                    <li
                      key={col.name}
                      onClick={() => onInsertToken && onInsertToken(col.name)}
                      className="flex items-center justify-between px-3 py-1.5 text-[11px] hover:bg-stone-100 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                      title={activeMode === 'sql' ? `Insert "${col.name}" into editor` : `${col.name} (${col.type})`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {col.pk ? (
                          <KeyRound className="w-3 h-3 text-amber-600 dark:text-amber-400 flex-shrink-0" title="Primary Key" />
                        ) : col.fk ? (
                          <Link2 className="w-3 h-3 text-sky-600 dark:text-sky-400 flex-shrink-0" title={`FK → ${col.fk}`} />
                        ) : (
                          <span className="w-3 h-3 flex-shrink-0" />
                        )}
                        <span className="font-mono text-slate-700 dark:text-slate-300 truncate">{col.name}</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 uppercase ml-2 flex-shrink-0">
                        {col.type}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <div className="px-4 py-2.5 border-t border-stone-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 bg-stone-50 dark:bg-slate-900/60">
        Read-only SQLite (mode=ro)
      </div>
    </aside>
  );
}
