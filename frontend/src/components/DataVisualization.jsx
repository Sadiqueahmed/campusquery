import React, { useState, useMemo } from 'react';
import { BarChart3, TrendingUp, Award, Layers } from 'lucide-react';

export default function DataVisualization({ columns, rows }) {
  const { labelColIdx, numericColIndices } = useMemo(() => {
    if (!columns || !rows || rows.length === 0) {
      return { labelColIdx: -1, numericColIndices: [] };
    }

    let labelIdx = -1;
    const numIndices = [];

    columns.forEach((_, idx) => {
      let isNumeric = true;
      let hasData = false;

      for (let r = 0; r < Math.min(rows.length, 10); r++) {
        const val = rows[r][idx];
        if (val !== null && val !== undefined && val !== '') {
          hasData = true;
          if (typeof val !== 'number' && isNaN(Number(val))) {
            isNumeric = false;
            break;
          }
        }
      }

      if (hasData && isNumeric) {
        numIndices.push(idx);
      } else if (labelIdx === -1) {
        labelIdx = idx;
      }
    });

    if (labelIdx === -1 && columns.length > 0) {
      labelIdx = 0;
    }

    return {
      labelColIdx: labelIdx,
      numericColIndices: numIndices,
    };
  }, [columns, rows]);

  const [selectedNumIdx, setSelectedNumIdx] = useState(
    numericColIndices.length > 0 ? numericColIndices[0] : -1
  );

  React.useEffect(() => {
    if (numericColIndices.length > 0 && !numericColIndices.includes(selectedNumIdx)) {
      setSelectedNumIdx(numericColIndices[0]);
    }
  }, [numericColIndices, selectedNumIdx]);

  if (numericColIndices.length === 0 || rows.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
        <BarChart3 className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
        <p>No numeric columns available for charting.</p>
      </div>
    );
  }

  const activeNumIdx = selectedNumIdx !== -1 ? selectedNumIdx : numericColIndices[0];

  const chartData = rows.map((row) => {
    const rawVal = row[activeNumIdx];
    const numVal = rawVal !== null && rawVal !== undefined && rawVal !== '' ? Number(rawVal) : 0;
    const label = labelColIdx !== -1 && row[labelColIdx] !== null ? String(row[labelColIdx]) : 'Record';
    return { label, value: numVal };
  });

  const formatStat = (num) => {
    if (!Number.isFinite(num)) return '0';
    return Number.isInteger(num) ? String(num) : num.toFixed(1);
  };

  const values = chartData.map((d) => d.value).filter((v) => !isNaN(v));
  const maxVal = values.length > 0 ? Math.max(...values, 0) : 1;
  const avgVal = values.length > 0 ? formatStat(values.reduce((a, b) => a + b, 0) / values.length) : '0';
  const totalVal = values.length > 0 ? formatStat(values.reduce((a, b) => a + b, 0)) : '0';

  return (
    <div className="p-4 space-y-4 bg-slate-50/70 dark:bg-slate-950/40">
      {numericColIndices.length > 1 && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Metric:</span>
          <div className="flex flex-wrap gap-1">
            {numericColIndices.map((idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => setSelectedNumIdx(idx)}
                className={`text-xs px-2.5 py-1 rounded-md transition-colors ${
                  activeNumIdx === idx
                    ? 'bg-teal-700 text-white font-medium shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {columns[idx]}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px]">
            <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Highest</span>
          </div>
          <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatStat(maxVal)}</div>
        </div>

        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px]">
            <TrendingUp className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Average</span>
          </div>
          <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">{avgVal}</div>
        </div>

        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px]">
            <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Records</span>
          </div>
          <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">{chartData.length}</div>
        </div>

        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px]">
            <BarChart3 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Total</span>
          </div>
          <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">{totalVal}</div>
        </div>
      </div>

      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {chartData.map((item, i) => {
          const pct = maxVal > 0 && item.value > 0 ? Math.max((item.value / maxVal) * 100, 2) : 0;
          return (
            <div key={i} className="group text-xs">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[240px]" title={item.label}>
                  {item.label}
                </span>
                <span className="font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 ml-2">
                  {formatStat(item.value)}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all duration-300 group-hover:bg-teal-700 dark:group-hover:bg-teal-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
