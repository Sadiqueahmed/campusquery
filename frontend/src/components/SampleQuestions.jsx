import React from 'react';

const QUESTIONS = [
  'Which students scored above 80% in Mathematics?',
  'List all courses taken by Rahul and his grades.',
  'What is the average marks per course?',
  'Show all students enrolled in Computer Science and give me the CSV.',
];

export default function SampleQuestions({ onSelect }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
      {QUESTIONS.map((q) => (
        <button
          type="button"
          key={q}
          onClick={() => onSelect(q)}
          className="text-left text-xs sm:text-sm px-3.5 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500/60 dark:hover:border-teal-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 transition-colors"
        >
          {q}
        </button>
      ))}
    </div>
  );
}
