import React, { Suspense, lazy, useState, useRef, useEffect, useCallback } from 'react';
import { History, Plus, Send, Loader2, AlertCircle } from 'lucide-react';
import { sendQuestion, fetchHistory, clearHistory, checkHealth } from './api';
import ChatMessage from './components/ChatMessage';
import SampleQuestions from './components/SampleQuestions';
import ThemeToggle from './components/ThemeToggle';

const HistoryDrawer = lazy(() => import('./components/HistoryDrawer'));

const MAX_QUESTION_LENGTH = 500;

export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [historyError, setHistoryError] = useState('');
  const [health, setHealth] = useState(null);

  const chatEndRef = useRef(null);
  const inputRef = useRef(null);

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
    loadHistory();
    checkHealth()
      .then((data) => setHealth(data))
      .catch(() => setHealth({ status: 'unreachable', db_connected: false, llm_configured: false }));
  }, [loadHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);

  const handleSend = async (text) => {
    const question = (text || input).trim();
    if (!question || loading) return;

    const recentHistory = messages.slice(-6).map((m) => ({
      role: m.role,
      content: (m.role === 'user' ? m.content : m.answer || '').slice(0, 1000),
      sql: m.sql || null,
    }));

    setMessages((prev) => [...prev, { role: 'user', content: question }]);
    setInput('');
    setLoading(true);

    try {
      const data = await sendQuestion(question, recentHistory);
      setMessages((prev) => [...prev, { role: 'assistant', ...data }]);
      loadHistory();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          answer: 'Could not reach the server. Please verify the backend is running.',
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

  const handleNewChat = () => {
    setMessages([]);
    setInput('');
    inputRef.current?.focus();
  };

  const handleClearHistory = async () => {
    setHistoryError('');
    try {
      await clearHistory();
      setHistoryList([]);
    } catch (err) {
      setHistoryError(err.message || 'Failed to clear history.');
    }
  };

  const serviceIssue =
    health && !health.db_connected
      ? 'Database unavailable. Ensure the backend is running and seeded.'
      : health && !health.llm_configured
      ? 'No LLM API key configured in backend/.env.'
      : '';

  return (
    <div className="flex flex-col h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              CampusQuery
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Student &amp; Course Records
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                aria-label="Start new chat"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setHistoryError('');
                loadHistory();
                setHistoryOpen(true);
              }}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="View query history"
            >
              <History className="w-4 h-4" />
              <span className="hidden sm:inline">History</span>
              {historyList.length > 0 && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  ({historyList.length})
                </span>
              )}
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {serviceIssue && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 px-4 py-2">
          <div className="max-w-3xl mx-auto flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{serviceIssue}</span>
          </div>
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-3xl mx-auto h-full">
          {messages.length === 0 && !loading ? (
            <div className="flex flex-col items-center justify-center min-h-full text-center py-8">
              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                Query student and course records
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-md">
                Ask in plain English to inspect grades, enrollments, department averages, or export results to CSV.
              </p>
              <SampleQuestions onSelect={handleSend} />
            </div>
          ) : (
            <div className="space-y-4 pb-4">
              {messages.map((msg, i) => (
                <ChatMessage key={i} message={msg} />
              ))}

              {loading && (
                <div
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-2.5 max-w-md"
                  role="status"
                  aria-label="Loading"
                >
                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-600/75 dark:bg-teal-400/80 typing-dot" />
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-600/75 dark:bg-teal-400/80 typing-dot" />
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-600/75 dark:bg-teal-400/80 typing-dot" />
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Querying records...
                    </span>
                  </div>
                  <div className="space-y-1.5 animate-pulse">
                    <div className="h-2.5 w-3/4 rounded bg-slate-200/80 dark:bg-slate-800" />
                    <div className="h-2.5 w-1/2 rounded bg-slate-200/60 dark:bg-slate-800/70" />
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-end gap-2 bg-slate-50 dark:bg-slate-800/70 rounded-xl p-1.5 border border-slate-200 dark:border-slate-700 focus-within:border-teal-600 dark:focus-within:border-teal-500 focus-within:bg-white dark:focus-within:bg-slate-900 transition-colors">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder="Ask about students, courses, grades, or marks..."
              rows={1}
              aria-label="Ask a question"
              className="flex-1 bg-transparent resize-none border-none outline-none text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 max-h-32 px-2.5 py-1.5"
            />
            {input.length >= 400 && (
              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 pb-2 px-1">
                {input.length}/{MAX_QUESTION_LENGTH}
              </span>
            )}
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!input.trim() || loading}
              className="p-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-40 transition-colors"
              aria-label="Send message"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </footer>

      {historyOpen && (
        <Suspense fallback={null}>
          <HistoryDrawer
            isOpen={historyOpen}
            onClose={() => setHistoryOpen(false)}
            history={historyList}
            onSelectQuery={(q) => handleSend(q)}
            onClearHistory={handleClearHistory}
            error={historyError}
          />
        </Suspense>
      )}
    </div>
  );
}
