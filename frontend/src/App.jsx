import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GraduationCap, History, Plus, Send, Loader2, Bot, AlertCircle } from 'lucide-react';
import { sendQuestion, fetchHistory, clearHistory, checkHealth } from './api';
import ChatMessage from './components/ChatMessage';
import SampleQuestions from './components/SampleQuestions';
import HistoryDrawer from './components/HistoryDrawer';
import ThemeToggle from './components/ThemeToggle';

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

    const userMsg = { role: 'user', content: question };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const data = await sendQuestion(question, recentHistory);
      const assistantMsg = { role: 'assistant', ...data };
      setMessages((prev) => [...prev, assistantMsg]);
      loadHistory();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          answer: 'Could not reach the assistant right now. Please try again in a moment.',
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

  const nlHistoryCount = historyList.filter((h) => !h.question?.startsWith('SQL: ')).length;
  const serviceIssue =
    health && (!health.db_connected || !health.llm_configured)
      ? !health.db_connected
        ? 'Database unavailable. Ensure the backend is running and seeded.'
        : 'LLM API key not configured — basic built-in academic queries are still available.'
      : '';

  return (
    <div className="flex flex-col h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* ── Chatbot Header ── */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shadow-sm">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  CampusQuery
                </h1>
                {health && (
                  <span
                    className={`inline-block w-2 h-2 rounded-full ${
                      health.db_connected && health.llm_configured
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                    }`}
                    title={
                      health.db_connected && health.llm_configured
                        ? `Connected (${health.counts?.students ?? 0} students, ${health.counts?.courses ?? 0} courses)`
                        : serviceIssue
                    }
                    aria-label={health.db_connected && health.llm_configured ? 'System online' : 'System degraded'}
                  />
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Student &amp; Course Assistant
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-300 transition-colors"
                aria-label="Start new chat"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setHistoryError('');
                loadHistory();
                setHistoryOpen(true);
              }}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="View recent questions"
              aria-label="View recent questions"
            >
              <History className="w-4 h-4" />
              <span className="hidden sm:inline">History</span>
              {nlHistoryCount > 0 && (
                <span className="text-[10px] font-semibold px-1.5 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  {nlHistoryCount}
                </span>
              )}
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* ── Service Warning Banner (if DB/LLM unavailable) ── */}
      {serviceIssue && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900/60 px-4 py-2">
          <div className="max-w-3xl mx-auto flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{serviceIssue}</span>
          </div>
        </div>
      )}

      {/* ── Conversation Feed ── */}
      <main className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-3xl mx-auto h-full">
          {messages.length === 0 && !loading ? (
            <div className="flex flex-col items-center justify-center min-h-full text-center py-8">
              <div className="w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-900 flex items-center justify-center mb-4 shadow-sm">
                <GraduationCap className="w-7 h-7 text-teal-700 dark:text-teal-400" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
                How can I help you today?
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-7 max-w-md leading-relaxed">
                Ask about student grades, course enrollments, department performance, or request a downloadable report.
              </p>
              <SampleQuestions onSelect={handleSend} />
            </div>
          ) : (
            <div className="space-y-5 pb-4">
              {messages.map((msg, i) => (
                <ChatMessage key={i} message={msg} />
              ))}

              {loading && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-950 border border-teal-200 dark:border-teal-800 flex items-center justify-center flex-shrink-0">
                    <Bot className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                    <div className="flex items-center gap-1.5 h-4">
                      <span className="w-2 h-2 rounded-full bg-teal-600/70 typing-dot" />
                      <span className="w-2 h-2 rounded-full bg-teal-600/70 typing-dot" />
                      <span className="w-2 h-2 rounded-full bg-teal-600/70 typing-dot" />
                    </div>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          )}
        </div>
      </main>

      {/* ── Chat Input Composer ── */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5">
        <div className="max-w-3xl mx-auto">
          {messages.length > 0 && (
            <div className="mb-2.5">
              <SampleQuestions onSelect={handleSend} compact={true} />
            </div>
          )}
          <div className="flex items-end gap-2 bg-slate-50 dark:bg-slate-800/80 rounded-2xl p-2 border border-slate-200 dark:border-slate-700 focus-within:border-teal-600 dark:focus-within:border-teal-500 focus-within:bg-white dark:focus-within:bg-slate-900 transition-all shadow-sm">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder="Ask a question about students, courses, or grades..."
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
              className="p-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-40 transition-colors shadow-sm"
              aria-label="Send message"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </footer>

      {/* ── Recent Questions Drawer ── */}
      <HistoryDrawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        history={historyList}
        onSelectQuery={(q) => handleSend(q)}
        onClearHistory={handleClearHistory}
        error={historyError}
      />
    </div>
  );
}
