import React, { useState, useRef, useEffect } from 'react';
import { AlertTriangle, ShieldAlert, Copy, Check } from 'lucide-react';
import SqlResultPanel from './SqlResultPanel';

function AnswerText({ text }) {
  const lines = (text || '').split('\n');
  const blocks = [];
  let listItems = [];

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`list-${blocks.length}`} className="space-y-1 pl-5 list-disc">
        {listItems.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  for (const line of lines) {
    const bulletMatch = line.match(/^\s*[-*•]\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
    } else {
      flushList();
      if (line.trim() === '') {
        blocks.push(<div key={`gap-${blocks.length}`} className="h-1" />);
      } else {
        blocks.push(<p key={`p-${blocks.length}`}>{line}</p>);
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
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="bg-teal-700 dark:bg-teal-700 text-white rounded-2xl rounded-br-sm px-4 py-2.5 max-w-[80%]">
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>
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
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const isBlocked = error?.code === 'blocked_unsafe_sql';
  const isRefusal = error?.code === 'cannot_answer';
  const isError = Boolean(error) && !isBlocked && !isRefusal;

  const cardStyle = isBlocked || isError
    ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900/60'
    : isRefusal
      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60'
      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800';

  return (
    <div className="space-y-2.5">
      <div className={`rounded-xl border px-4 py-3 ${cardStyle}`}>
        {error && (
          <div className="flex items-center gap-1.5 mb-1.5 text-xs font-medium">
            {isBlocked ? (
              <>
                <ShieldAlert className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                <span className="text-red-700 dark:text-red-400">Query blocked</span>
              </>
            ) : isRefusal ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span className="text-amber-700 dark:text-amber-400">Out of scope</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                <span className="text-red-700 dark:text-red-400">Error</span>
              </>
            )}
          </div>
        )}

        <AnswerText text={answer} />

        {answer && !error && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={handleCopyAnswer}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 transition-colors"
              aria-label="Copy answer"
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

      {columns?.length > 0 && rows?.length > 0 && (
        <SqlResultPanel
          columns={columns}
          rows={rows}
          rowCount={row_count}
          sql={sql}
          csvAvailable={csv_available}
        />
      )}
    </div>
  );
}
