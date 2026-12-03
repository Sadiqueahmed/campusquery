import React from 'react';

const QUESTIONS = [
  'Which students scored above 80% in Mathematics?',
  'List all courses taken by Rahul and his grades.',
  'What is the average marks per course?',
  'Show all students enrolled in Computer Science and give me the CSV.',
];

export default function SampleQuestions({ onSelect, compact = false }) {
  if (compact) {
    return (
      <div className="flex flex-wrap gap-1.5">
        {QUESTIONS.map((q) => (
          <button
            type="button"
            key={q}
            onClick={() => onSelect(q)}
            className="text-xs px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300 transition-colors truncate max-w-[260px]"
            title={q}
          >
            {q}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
      {QUESTIONS.map((q) => (
        <button
          type="button"
          key={q}
          onClick={() => onSelect(q)}
          className="text-left text-xs sm:text-sm px-4 py-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-400 dark:hover:border-teal-600 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 text-slate-700 dark:text-slate-200 transition-all shadow-sm"
        >
          {q}
        </button>
      ))}
    </div>
  );
}
