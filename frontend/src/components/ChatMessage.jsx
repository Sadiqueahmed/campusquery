import React, { useState } from 'react';
import { Download, Loader2, AlertTriangle, ShieldAlert, Bot, User, Copy, Check } from 'lucide-react';
import SqlResultPanel from './SqlResultPanel';
import { exportCsv } from '../api';

function renderInline(text) {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function FormattedAnswer({ text }) {
  const lines = (text || '').split('\n');
  const blocks = [];
  let listItems = [];
  let listOrdered = false;

  const flushList = () => {
    if (listItems.length === 0) return;
    const Tag = listOrdered ? 'ol' : 'ul';
    blocks.push(
      <Tag
        key={`list-${blocks.length}`}
        className={`space-y-1 pl-5 ${listOrdered ? 'list-decimal' : 'list-disc'}`}
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  for (const line of lines) {
    const bulletMatch = line.match(/^\s*[-*•]\s+(.+)$/);
    const orderedMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList();
      listOrdered = false;
      listItems.push(bulletMatch[1]);
    } else if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) flushList();
      listOrdered = true;
      listItems.push(orderedMatch[1]);
    } else {
      flushList();
      if (line.trim() === '') {
        blocks.push(<div key={`gap-${blocks.length}`} className="h-1" />);
      } else {
        blocks.push(<p key={`p-${blocks.length}`}>{renderInline(line)}</p>);
      }
    }
  }
  flushList();

  return (
    <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 space-y-1.5">
      {blocks}
    </div>
  );
}

export default function ChatMessage({ message }) {
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvError, setCsvError] = useState('');
  const [copied, setCopied] = useState(false);

  if (message.role === 'user') {
    return (
      <div className="flex items-start gap-3 justify-end">
        <div className="bg-teal-700 dark:bg-teal-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[80%] shadow-sm">
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>
        </div>
        <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
          <User className="w-4 h-4 text-slate-600 dark:text-slate-300" />
        </div>
      </div>
    );
  }

  const { answer, sql, columns, rows, row_count, csv_available, error } = message;

  const handleCopyAnswer = async () => {
    if (!answer) return;
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const handleDownloadCsv = async () => {
    if (!sql) return;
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

  const isRefusal = error?.code === 'cannot_answer';
  const isBlocked = error?.code === 'blocked_unsafe_sql';
  const isServerError = error && !isRefusal && !isBlocked;

  return (
    <div className="flex items-start gap-3">
      <div className="w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-950 border border-teal-200 dark:border-teal-800 flex items-center justify-center flex-shrink-0">
        <Bot className="w-4 h-4 text-teal-700 dark:text-teal-400" />
      </div>

      <div className="min-w-0 max-w-[85%] space-y-2.5">
        <div
          className={`group relative rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm ${
            isBlocked
              ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60'
              : isRefusal
              ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60'
              : isServerError
              ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          {(isBlocked || isRefusal) && (
            <div className="flex items-center gap-1.5 mb-1.5">
              {isBlocked ? (
                <>
                  <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                  <span className="text-xs font-semibold text-red-700 dark:text-red-400">Request restricted</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Unable to answer</span>
                </>
              )}
            </div>
          )}
          {isServerError && (
            <div className="flex items-center gap-1.5 mb-1.5">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
              <span className="text-xs font-semibold text-red-700 dark:text-red-400">Something went wrong</span>
            </div>
          )}
          <FormattedAnswer text={answer} />

          {answer && !error && (
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={handleCopyAnswer}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 transition-colors"
                aria-label="Copy answer"
                title="Copy answer"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {columns && columns.length > 0 && rows && rows.length > 0 && (
          <SqlResultPanel columns={columns} rows={rows} rowCount={row_count} />
        )}

        {csv_available && row_count > 0 && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={csvLoading}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors shadow-sm"
              aria-label="Download results as CSV"
            >
              {csvLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>Download CSV</span>
            </button>
            {csvError && (
              <p className="text-xs text-red-600 dark:text-red-400">{csvError}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
