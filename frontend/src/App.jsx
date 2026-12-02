import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Search,
  Table2,
  Terminal,
  Trash2,
  History,
  Send,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { sendQuestion, fetchHistory, clearHistory, fetchSchema } from './api';
import ChatMessage from './components/ChatMessage';
import SampleQuestions from './components/SampleQuestions';
import HistoryDrawer from './components/HistoryDrawer';
import ThemeToggle from './components/ThemeToggle';
import SchemaSidebar from './components/SchemaSidebar';
import RecordsBrowser from './components/RecordsBrowser';
import SqlWorkbench from './components/SqlWorkbench';

const DEFAULT_WORKBENCH_SQL =
  'SELECT s.roll_number, s.name AS student_name, s.department, c.course_name, e.marks, e.grade\n' +
  'FROM enrollments e\n' +
  'JOIN students s ON e.student_id = s.id\n' +
  'JOIN courses c ON e.course_id = c.id\n' +
  'ORDER BY e.marks DESC\n' +
  'LIMIT 20';

export default function App() {
  const [activeMode, setActiveMode] = useState('ask'); // 'ask' | 'records' | 'sql'
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [schema, setSchema] = useState(null);

  // Records browser state
  const [browseTable, setBrowseTable] = useState('students');

  // SQL workbench state
  const [workbenchSql, setWorkbenchSql] = useState(DEFAULT_WORKBENCH_SQL);

  // Natural-language query state
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // History drawer state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState([]);

  const chatEndRef = useRef(null);
  const inputRef = useRef(null);

  const loadSchema = useCallback(async () => {
    try {
      const data = await fetchSchema();
      setSchema(data);
    } catch (err) {
      console.warn('Failed to fetch schema:', err);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const data = await fetchHistory();
      if (Array.isArray(data)) {
        setHistoryList(data);
      }
    } catch (err) {
      console.warn('Failed to fetch history:', err);
    }
  }, []);

  useEffect(() => {
    loadSchema();
    loadHistory();
  }, [loadSchema, loadHistory]);

  useEffect(() => {
    if (activeMode === 'ask') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, activeMode]);

  const handleSend = async (text) => {
    const question = (text || input).trim();
    if (!question || loading) return;

    setActiveMode('ask');
    const userMsg = { role: 'user', content: question };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const data = await sendQuestion(question);
      const assistantMsg = { role: 'assistant', ...data };
      setMessages((prev) => [...prev, assistantMsg]);
      loadHistory();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          answer: 'Could not reach the backend API. Ensure the FastAPI server is running.',
          error: { code: 'network_error', message: err.message },
          columns: [],
          rows: [],
          row_count: 0,
          csv_available: false,
        },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClearChat = () => {
    setMessages([]);
    setInput('');
  };

  const handleClearHistory = async () => {
    try {
      await clearHistory();
      setHistoryList([]);
    } catch (err) {
      alert('Failed to clear history: ' + err.message);
    }
  };

  const handleOpenInSql = (sqlText) => {
    setWorkbenchSql(sqlText);
    setActiveMode('sql');
  };

  const handleSelectTableFromSidebar = (tableName) => {
    if (activeMode === 'sql') {
      setWorkbenchSql(`SELECT * FROM ${tableName} LIMIT 50`);
    } else {
      setBrowseTable(tableName);
      setActiveMode('records');
    }
  };

  const handleInsertToken = (colName) => {
    if (activeMode === 'sql') {
      setWorkbenchSql((prev) => (prev ? `${prev} ${colName}` : colName));
    }
  };

  const totalSummary = schema?.tables
    ? schema.tables.map((t) => `${t.row_count} ${t.name}`).join(' · ')
    : 'SQLite';

  return (
    <div className="flex flex-col h-screen bg-stone-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* ── Top Portal Header ── */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-20">
        {/* Left: Brand & Sidebar Toggle */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="hidden md:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors"
            title={sidebarOpen ? 'Hide schema sidebar' : 'Show schema sidebar'}
            aria-label="Toggle schema sidebar"
          >
            {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>

          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-700 dark:bg-teal-600 text-white font-bold text-xs flex items-center justify-center tracking-tight shadow-xs">
              CQ
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
                CampusQuery
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {totalSummary}
              </p>
            </div>
          </div>
        </div>

        {/* Center: Primary Workspace Tabs */}
        <nav className="inline-flex rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-100/80 dark:bg-slate-950 p-0.5" aria-label="Workspace mode">
          <button
            onClick={() => setActiveMode('ask')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeMode === 'ask'
                ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Ask Query</span>
          </button>

          <button
            onClick={() => setActiveMode('records')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeMode === 'records'
                ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Records Browser</span>
          </button>

          <button
            onClick={() => setActiveMode('sql')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeMode === 'sql'
                ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>SQL Workbench</span>
          </button>
        </nav>

        {/* Right: Utilities */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              loadHistory();
              setHistoryOpen(true);
            }}
            className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 px-2.5 py-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors"
            title="View query log"
            aria-label="View query log"
          >
            <History className="w-4 h-4" />
            <span className="hidden sm:inline">Log</span>
            {historyList.length > 0 && (
              <span className="text-[10px] font-mono font-semibold px-1.5 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                {historyList.length}
              </span>
            )}
          </button>

          <ThemeToggle />

          {activeMode === 'ask' && messages.length > 0 && (
            <button
              onClick={handleClearChat}
              className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors px-2 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
              aria-label="Clear query feed"
              title="Clear query feed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
        </div>
      </header>

      {/* ── Main Split Workspace ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Schema Sidebar */}
        {sidebarOpen && (
          <div className="hidden md:flex">
            <SchemaSidebar
              schema={schema}
              activeMode={activeMode}
              onSelectTable={handleSelectTableFromSidebar}
              onInsertToken={handleInsertToken}
            />
          </div>
        )}

        {/* Active Mode Content */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {activeMode === 'records' && (
            <RecordsBrowser
              activeTable={browseTable}
              onTableChange={setBrowseTable}
              departments={schema?.departments || []}
              semesters={schema?.semesters || []}
              onOpenInSql={handleOpenInSql}
            />
          )}

          {activeMode === 'sql' && (
            <SqlWorkbench
              sql={workbenchSql}
              onSqlChange={setWorkbenchSql}
              onQueryExecuted={loadHistory}
            />
          )}

          {activeMode === 'ask' && (
            <>
              <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
                <div className="max-w-3xl mx-auto space-y-5">
                  {messages.length === 0 && !loading && (
                    <div className="py-10 space-y-6">
                      <div className="space-y-2">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                          Student &amp; Course Query Portal
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
                          Ask a question in plain English, browse tables directly in{' '}
                          <button
                            onClick={() => setActiveMode('records')}
                            className="text-teal-700 dark:text-teal-400 font-medium underline underline-offset-2"
                          >
                            Records Browser
                          </button>
                          , or write custom queries in{' '}
                          <button
                            onClick={() => setActiveMode('sql')}
                            className="text-teal-700 dark:text-teal-400 font-medium underline underline-offset-2"
                          >
                            SQL Workbench
                          </button>
                          .
                        </p>
                      </div>
                      <SampleQuestions onSelect={handleSend} />
                    </div>
                  )}

                  {messages.map((msg, i) => (
                    <ChatMessage key={i} message={msg} onOpenInSql={handleOpenInSql} />
                  ))}

                  {loading && (
                    <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs max-w-md">
                      <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                        <span className="text-xs text-slate-600 dark:text-slate-400">
                          Querying academic records...
                        </span>
                      </div>
                    </div>
                  )}

                  <div ref={chatEndRef} />
                </div>
              </main>

              <footer className="px-4 sm:px-8 py-3.5 border-t border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="max-w-3xl mx-auto">
                  {messages.length > 0 && (
                    <div className="mb-2">
                      <SampleQuestions onSelect={handleSend} compact={true} />
                    </div>
                  )}
                  <div className="flex items-end gap-2 bg-stone-50 dark:bg-slate-800/80 rounded-xl p-2 border border-stone-200 dark:border-slate-700 focus-within:border-teal-600 dark:focus-within:border-teal-500 transition-colors">
                    <textarea
                      ref={inputRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Ask about student grades, course enrollments, or department averages..."
                      rows={1}
                      className="flex-1 bg-transparent resize-none border-none outline-hidden text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 max-h-32 px-2 py-1"
                    />
                    <button
                      onClick={() => handleSend()}
                      disabled={!input.trim() || loading}
                      className="p-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-40 transition-colors shadow-xs"
                      aria-label="Run natural language query"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </footer>
            </>
          )}
        </div>
      </div>

      {/* ── Query Log Drawer ── */}
      <HistoryDrawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        history={historyList}
        onSelectQuery={(q) => handleSend(q)}
        onOpenSql={handleOpenInSql}
        onClearHistory={handleClearHistory}
      />
    </div>
  );
}
