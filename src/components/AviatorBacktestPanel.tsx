import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileUp,
  History,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import ChartLegend from './ChartLegend.tsx';
import type {
  AviatorBacktestResult,
  AviatorMode,
  AviatorRound,
} from '../types.ts';

interface AviatorBacktestPanelProps {
  aviatorBankroll: number;
  dailyStopLossPct: number;
  currentLiveRounds: AviatorRound[];
  onAskAgent: (prompt: string) => void;
}

const SAMPLE_MIXED_40 =
  '1.48, 2.34, 1.12, 3.85, 1.67, 1.92, 5.41, 1.54, 2.08, 1.76, 1.42, 2.19, 1.05, 1.18, 1.24, 1.11, 1.89, 2.65, 1.45, 3.12, 1.78, 1.62, 1.14, 1.22, 1.08, 4.75, 1.95, 2.40, 1.51, 1.38, 1.83, 6.20, 1.44, 1.29, 2.15, 1.72, 1.58, 3.04, 1.49, 2.28';

const SAMPLE_VOLATILE_30 =
  '1.65, 1.42, 1.18, 1.04, 1.25, 1.19, 1.31, 1.09, 1.22, 1.15, 2.40, 1.12, 1.07, 1.28, 1.14, 1.01, 1.33, 1.85, 1.21, 1.16, 1.09, 1.44, 1.27, 1.11, 2.95, 1.19, 1.05, 1.26, 1.74, 1.39';

function parseMultipliersText(raw: string): number[] {
  return raw
    .replace(/x/gi, ' ')
    .split(/[\s,;|\n\r]+/)
    .map((token) => Number(token.trim().replace(',', '.')))
    .filter((n) => Number.isFinite(n) && n >= 1.0 && n <= 1000);
}

function DualEquityChart({
  points,
  initialBankroll,
}: {
  points: { round: number; strategyBalance: number; blindBalance: number }[];
  initialBankroll: number;
}) {
  if (points.length < 2) return null;
  const allValues = points.flatMap((p) => [p.strategyBalance, p.blindBalance]);
  const min = Math.min(...allValues, initialBankroll * 0.94);
  const max = Math.max(...allValues, initialBankroll * 1.04);
  const span = Math.max(1, max - min);
  const w = 640;
  const h = 180;

  const toPoly = (key: 'strategyBalance' | 'blindBalance') =>
    points
      .map((p, idx) => {
        const x = 16 + (idx / (points.length - 1)) * (w - 32);
        const y = h - 20 - ((p[key] - min) / span) * (h - 36);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const baselineY = h - 20 - ((initialBankroll - min) / span) * (h - 36);
  const last = points[points.length - 1];
  const strategyBeatBlind = last.strategyBalance >= last.blindBalance;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>Evolución del Bankroll: Predictor vs Apuesta Ciega (1.35x en todas las rondas)</span>
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span className={strategyBeatBlind ? 'text-emerald-400' : 'text-sky-400'}>
            — Predictor Filtrado
          </span>
          <span className="text-slate-400">- - Apuesta Ciega</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-48 bg-[#0B111A] rounded-lg border border-slate-800/80"
      >
        <line
          x1={16}
          x2={w - 16}
          y1={baselineY}
          y2={baselineY}
          stroke="#1E293B"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          stroke="#64748B"
          strokeDasharray="4 4"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPoly('blindBalance')}
        />
        <polyline
          fill="none"
          stroke={strategyBeatBlind ? '#10B981' : '#0EA5E9'}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPoly('strategyBalance')}
        />
      </svg>

      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
        <span>Inicio (${initialBankroll.toLocaleString('en-US')})</span>
        <span>Ronda {Math.floor(points.length / 2)}</span>
        <span>Final (${last.strategyBalance.toLocaleString('en-US')})</span>
      </div>
    </div>
  );
}

export default function AviatorBacktestPanel({
  aviatorBankroll,
  dailyStopLossPct,
  currentLiveRounds,
  onAskAgent,
}: AviatorBacktestPanelProps) {
  const [rawText, setRawText] = useState(SAMPLE_MIXED_40);
  const [lookbackWindow, setLookbackWindow] = useState(10);
  const [strategyMode, setStrategyMode] = useState<'AUTO' | AviatorMode>('AUTO');
  const [logFilter, setLogFilter] = useState<'TODAS' | 'APOSTADAS' | 'SALVADAS'>('TODAS');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AviatorBacktestResult | null>(null);

  const parsedMultipliers = parseMultipliersText(rawText);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setErrorMsg(null);
  };

  const handleRunBacktest = async () => {
    setErrorMsg(null);
    if (parsedMultipliers.length < 10) {
      setErrorMsg(
        'Ingresa o carga al menos 10 multiplicadores válidos (>= 1.00x) separados por coma, espacio o salto de línea.',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/aviator/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          multipliers: parsedMultipliers,
          initialBankroll: aviatorBankroll,
          dailyStopLossPct,
          lookbackWindow,
          strategyMode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'No se pudo ejecutar el backtesting.');
      }
      setResult(json as AviatorBacktestResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al procesar backtesting.');
    } finally {
      setLoading(false);
    }
  };

  const filteredLogs = (result?.roundsLog ?? []).filter((row) => {
    if (logFilter === 'APOSTADAS') return row.signal === 'APOSTAR';
    if (logFilter === 'SALVADAS') return row.outcome === 'OMITIDA_SALVADA';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Input & Configuration Panel */}
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Carga de Historial de Rondas Pasadas (Walk-Forward Backtesting)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Evalúa sin sesgo futuro cómo habría respondido cada señal del predictor (APOSTAR, ESPERAR o DETENER) frente a los multiplicadores reales observados.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRawText(SAMPLE_MIXED_40)}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition-colors whitespace-nowrap"
            >
              Muestra Mixta (40)
            </button>
            <button
              type="button"
              onClick={() => setRawText(SAMPLE_VOLATILE_30)}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition-colors whitespace-nowrap"
            >
              Muestra Alta Varianza (30)
            </button>
            <button
              type="button"
              onClick={() => {
                if (currentLiveRounds.length >= 10) {
                  setRawText(currentLiveRounds.map((r) => r.multiplier.toFixed(2)).join(', '));
                } else {
                  setErrorMsg('La sesión en vivo necesita al menos 10 rondas para exportarse al backtest.');
                }
              }}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition-colors whitespace-nowrap flex items-center gap-1.5"
            >
              <History className="w-3.5 h-3.5" />
              <span>Cargar Sesión Actual ({currentLiveRounds.length})</span>
            </button>
            <label className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-sky-300 cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1.5">
              <FileUp className="w-3.5 h-3.5" />
              <span>Subir CSV / TXT</span>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="backtest-raw-input" className="font-medium text-slate-300">
                Secuencia cronológica de multiplicadores pasados
              </label>
              <span className="font-mono tabular-nums text-slate-400">
                {parsedMultipliers.length} rondas detectadas
              </span>
            </div>
            <textarea
              id="backtest-raw-input"
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Pega multiplicadores separados por coma, espacio o salto de línea. Ej: 1.48, 2.34, 1.12, 3.85..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B111A] border border-slate-800 text-xs font-mono tabular-nums text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 leading-relaxed"
            />
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="bt-lookback" className="block text-xs text-slate-400">
                Ventana de Observación Previa
              </label>
              <select
                id="bt-lookback"
                value={lookbackWindow}
                onChange={(e) => setLookbackWindow(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#0B111A] border border-slate-800 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value={8}>8 rondas previas</option>
                <option value={10}>10 rondas previas</option>
                <option value={12}>12 rondas previas</option>
                <option value={15}>15 rondas previas</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="bt-strategy" className="block text-xs text-slate-400">
                Modo de Estrategia a Auditar
              </label>
              <select
                id="bt-strategy"
                value={strategyMode}
                onChange={(e) => setStrategyMode(e.target.value as 'AUTO' | AviatorMode)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B111A] border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="AUTO">Automático (Adaptativo del Predictor)</option>
                <option value="CONSERVADOR_1_35X">Conservador (1.35x + Filtro)</option>
                <option value="BALANCEADO_DOBLE">Doble Cobertura (1.40x + 2.40x)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleRunBacktest}
              disabled={loading || parsedMultipliers.length < 10}
              className="w-full px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              {loading ? 'Evaluando historial...' : 'Ejecutar Backtesting'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-950/35 border border-red-800/60 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Backtest Results */}
      {result && (
        <>
          {/* KPI Comparison Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
              <div className="text-xs text-slate-400">Balance Final vs Inicial</div>
              <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-50">
                ${result.finalBankroll.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div
                className={`mt-1.5 text-xs font-mono tabular-nums ${
                  result.roiPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                ROI: {result.roiPct >= 0 ? '+' : ''}
                {result.roiPct}% · Max DD -{result.maxDrawdownPct}%
              </div>
            </div>

            <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
              <div className="text-xs text-slate-400">Eficacia en Señales APOSTAR</div>
              <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-sky-400">
                {result.winRatePct}%
              </div>
              <div className="mt-1.5 text-xs text-slate-400 font-mono tabular-nums">
                {result.winsCount} aciertos / {result.signalsBetCount} entradas de {result.evaluatedRounds} rondas
              </div>
            </div>

            <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
              <div className="text-xs text-slate-400">Caídas Evitadas por Abstención</div>
              <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-emerald-400">
                {result.avoidedCrashesCount}
              </div>
              <div className="mt-1.5 text-xs text-slate-400 font-mono tabular-nums">
                Capital protegido: ~${result.avoidedLossEstimateUsd.toFixed(2)} ({result.signalsSkippedCount} omitidas)
              </div>
            </div>

            <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
              <div className="text-xs text-slate-400">Ventaja vs Apuesta Ciega</div>
              <div
                className={`mt-2 font-mono tabular-nums text-2xl font-semibold ${
                  result.alphaVsBlindPct >= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {result.alphaVsBlindPct >= 0 ? '+' : ''}
                {result.alphaVsBlindPct}%
              </div>
              <div className="mt-1.5 text-xs text-slate-400 font-mono tabular-nums">
                Apuesta ciega: ${result.blindFinalBankroll.toLocaleString('en-US')} ({result.blindRoiPct}%)
              </div>
            </div>
          </div>

          {/* Equity Curve Chart + Agent Audit CTA */}
          <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-100">
                  Comparativa de Rendimiento Histórico
                </h3>
                <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                  {result.evaluatedRounds} rondas evaluadas fuera de muestra (ventana de {result.lookbackWindow} rondas) · Stop-Loss diario {dailyStopLossPct}%
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onAskAgent(
                    `Analiza los resultados del backtesting de Aviator sobre ${result.evaluatedRounds} rondas históricas: ROI ${result.roiPct}%, acierto en entradas ${result.winRatePct}% (${result.winsCount}/${result.signalsBetCount}), ${result.avoidedCrashesCount} caídas evitadas por el filtro de seguridad y ventaja de ${result.alphaVsBlindPct}% frente a apuesta ciega. ¿La estrategia demuestra viabilidad financiera o requiere ajuste de ventana/target?`,
                  )
                }
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <Bot className="w-4 h-4 text-sky-400" />
                <span>Auditar Backtest con Bot</span>
              </button>
            </div>

            <DualEquityChart
              points={result.equityCurve}
              initialBankroll={result.initialBankroll}
            />
            <ChartLegend
              title="Cómo leer la comparativa de backtesting"
              explanation="Este gráfico compara paso a paso qué habría pasado con tu dinero en el historial cargado si seguías los filtros del predictor (omitir rachas peligrosas y respetar Stop-Loss) frente a apostar ciegamente 1.35x en todas las rondas sin protección."
              items={[
                {
                  colorClass: 'bg-emerald-500',
                  label: 'Predictor Filtrado (Sólida)',
                  meaning: 'Evolución del capital aplicando señales APOSTAR/ESPERAR/DETENER sin mirar el futuro.',
                  lineStyle: 'solid',
                },
                {
                  colorClass: 'bg-slate-400',
                  label: 'Apuesta Ciega (Punteada)',
                  meaning: 'Referencia de apostar fijo en cada ronda sin filtros de varianza ni pausa.',
                  lineStyle: 'dashed',
                },
                {
                  colorClass: 'bg-emerald-300',
                  label: 'Caída Evitada',
                  meaning: 'Ronda en la que el predictor dijo ESPERAR/DETENER y el crash ocurrió antes del objetivo.',
                  lineStyle: 'dot',
                },
                {
                  colorClass: 'bg-red-400',
                  label: 'Fallo',
                  meaning: 'Entrada autorizada donde el multiplicador cayó antes del retiro automático.',
                  lineStyle: 'dot',
                },
              ]}
            />
          </div>

          {/* Round-by-Round Verification Ledger */}
          <div className="bg-[#111827] border border-slate-800/90 rounded-xl overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-800">
              <h3 className="font-display text-base font-semibold text-slate-100">
                Auditoría Ronda por Ronda (Señal vs Resultado Real)
              </h3>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B111A] border border-slate-800 self-start sm:self-auto">
                {(
                  [
                    { id: 'TODAS', label: `Todas (${result.roundsLog.length})` },
                    { id: 'APOSTADAS', label: `Apostadas (${result.signalsBetCount})` },
                    { id: 'SALVADAS', label: `Caídas Evitadas (${result.avoidedCrashesCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLogFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      logFilter === tab.id
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[#0E1522] border-b border-slate-800 text-xs text-slate-400 font-medium">
                  <tr>
                    <th className="py-3 px-6">Ronda</th>
                    <th className="py-3 px-4 text-right">Crash Real</th>
                    <th className="py-3 px-4">Señal Predictor</th>
                    <th className="py-3 px-4 text-right">Target</th>
                    <th className="py-3 px-4 text-right">Stake</th>
                    <th className="py-3 px-4 text-right">PnL</th>
                    <th className="py-3 px-4 text-right">Balance</th>
                    <th className="py-3 px-6">Evaluación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {filteredLogs.map((row) => (
                    <tr key={row.roundIndex} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-6 font-mono tabular-nums text-slate-400">
                        #{row.roundIndex}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          row.actualMultiplier >= 2.0
                            ? 'text-emerald-400'
                            : row.actualMultiplier >= 1.35
                              ? 'text-sky-300'
                              : 'text-red-400'
                        }`}
                      >
                        {row.actualMultiplier.toFixed(2)}x
                      </td>
                      <td className="py-3 px-4 font-medium">
                        {row.signal === 'APOSTAR' && (
                          <span className="text-emerald-400">APOSTAR</span>
                        )}
                        {row.signal === 'ESPERAR' && (
                          <span className="text-amber-400">ESPERAR</span>
                        )}
                        {row.signal === 'DETENER' && (
                          <span className="text-red-400">DETENER</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                        {row.signal === 'APOSTAR' ? `${row.targetCashout.toFixed(2)}x` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                        {row.stakeUsd > 0 ? `$${row.stakeUsd.toFixed(2)}` : '—'}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-medium ${
                          row.pnlUsd > 0
                            ? 'text-emerald-400'
                            : row.pnlUsd < 0
                              ? 'text-red-400'
                              : 'text-slate-500'
                        }`}
                      >
                        {row.pnlUsd > 0 ? `+$${row.pnlUsd.toFixed(2)}` : row.pnlUsd < 0 ? `-$${Math.abs(row.pnlUsd).toFixed(2)}` : '$0.00'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-100">
                        ${row.balanceAfter.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-6 whitespace-nowrap">
                        {row.outcome === 'ACIERTO' && (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Acierto
                          </span>
                        )}
                        {row.outcome === 'FALLO' && (
                          <span className="inline-flex items-center gap-1 text-red-400">
                            <ShieldX className="w-3.5 h-3.5" />
                            Fallo
                          </span>
                        )}
                        {row.outcome === 'OMITIDA_SALVADA' && (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Caída Evitada
                          </span>
                        )}
                        {row.outcome === 'OMITIDA_OPORTUNIDAD' && (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Omitida Segura
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
