import { useState } from 'react';
import { ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';

export interface LegendItem {
  colorClass: string;
  label: string;
  meaning: string;
  lineStyle?: 'solid' | 'dashed' | 'dot';
}

interface ChartLegendProps {
  title?: string;
  items: LegendItem[];
  explanation: string;
  defaultOpen?: boolean;
}

export default function ChartLegend({
  title = 'Cómo leer esta gráfica',
  items,
  explanation,
  defaultOpen = true,
}: ChartLegendProps) {
  const [expanded, setExpanded] = useState(defaultOpen);

  return (
    <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {items.map((item) => (
            <div key={item.label} className="flex items-center gap-2 text-slate-300">
              {item.lineStyle === 'dashed' ? (
                <span
                  className={`inline-block w-4 border-t-2 border-dashed ${item.colorClass.replace('bg-', 'border-')}`}
                  aria-hidden="true"
                />
              ) : item.lineStyle === 'solid' ? (
                <span
                  className={`inline-block w-4 h-0.5 rounded-full ${item.colorClass}`}
                  aria-hidden="true"
                />
              ) : (
                <span
                  className={`inline-block w-2.5 h-2.5 rounded-full ${item.colorClass}`}
                  aria-hidden="true"
                />
              )}
              <span className="font-medium">{item.label}</span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>{expanded ? 'Ocultar explicación' : title}</span>
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {expanded && (
        <div className="rounded-lg bg-[#0B111A] border border-slate-800/80 px-3.5 py-2.5 space-y-2 text-slate-400 leading-relaxed">
          <p>{explanation}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-1">
            {items.map((item) => (
              <div key={`${item.label}-detail`} className="text-[11px]">
                <strong className="text-slate-200 font-medium">{item.label}:</strong>{' '}
                <span>{item.meaning}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
