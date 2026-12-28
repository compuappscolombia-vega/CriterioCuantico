import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Play,
  Plus,
  RotateCcw,
  ShieldX,
  Square,
} from 'lucide-react';
import type {
  AviatorAnalysis,
  AviatorMode,
  AviatorRound,
  AviatorSimulationResult,
} from '../types.ts';
import AviatorBacktestPanel from './AviatorBacktestPanel.tsx';
import ChartLegend from './ChartLegend.tsx';

interface AviatorViewProps {
  capitalUsd: number;
  dailyStopLossPct: number;
  currentDrawdownPct: number;
  analysis: AviatorAnalysis | null;
  rounds: AviatorRound[];
  onUpdateRounds: (nextRounds: AviatorRound[]) => void;
  onAskAgent: (prompt: string) => void;
}

function EquityCurveSvg({
  points,
  initialBankroll,
}: {
  points: { round: number; balance: number }[];
  initialBankroll: number;
}) {
  if (points.length < 2) return null;
  const balances = points.map((p) => p.balance);
  const min = Math.min(...balances, initialBankroll * 0.92);
  const max = Math.max(...balances, initialBankroll * 1.05);
  const span = Math.max(1, max - min);
  const w = 540;
  const h = 160;

  const baselineY = h - 18 - ((initialBankroll - min) / span) * (h - 32);
  const poly = points
    .map((p, i) => {
      const x = 14 + (i / (points.length - 1)) * (w - 28);
      const y = h - 18 - ((p.balance - min) / span) * (h - 32);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const positive = points[points.length - 1].balance >= initialBankroll;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-44 bg-[#0B111A] rounded-lg border border-slate-800/80"
    >
      <line
        x1={14}
        x2={w - 14}
        y1={baselineY}
        y2={baselineY}
        stroke="#334155"
        strokeDasharray="4 4"
        strokeWidth="1"
      />
      <polyline
        fill="none"
        stroke={positive ? '#10B981' : '#EF4444'}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={poly}
      />
    </svg>
  );
}

export default function AviatorView({
  capitalUsd,
  dailyStopLossPct,
  currentDrawdownPct,
  analysis,
  rounds,
  onUpdateRounds,
  onAskAgent,
}: AviatorViewProps) {
  const aviatorBankroll = Number((capitalUsd * 0.15).toFixed(2)); // Dedicated 15% risk-ringfenced Aviator bankroll
  const [subMode, setSubMode] = useState<'LIVE' | 'BACKTEST'>('LIVE');
  const [manualInput, setManualInput] = useState('');
  const [liveRunning, setLiveRunning] = useState(false);
  const [liveMultiplier, setLiveMultiplier] = useState(1.0);
  const [liveStatus, setLiveStatus] = useState<'IDLE' | 'VOLANDO' | 'COBRADO' | 'CRASH'>('IDLE');
  const [sessionPnL, setSessionPnL] = useState(0);
  const [simRoundsCount, setSimRoundsCount] = useState(1000);
  const [simStrategy, setSimStrategy] = useState<AviatorMode>('CONSERVADOR_1_35X');
  const [simTarget, setSimTarget] = useState(1.35);
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<AviatorSimulationResult | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);
  const liveActiveRef = useRef(false);
  const roundsRef = useRef<AviatorRound[]>(rounds);
  roundsRef.current = rounds;
  const analysisRef = useRef<AviatorAnalysis | null>(analysis);
  analysisRef.current = analysis;

  // Draw crisp exponential flight curve on Canvas
  const drawCanvas = (mult: number, crashed: boolean, cashedOut: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    // Background grid
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.7)';
    ctx.lineWidth = 1;
    for (let x = 40; x < width; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 30; y < height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const progress = Math.min(1, Math.log(Math.max(1, mult)) / Math.log(8));
    const endX = 24 + progress * (width - 64);
    const endY = height - 24 - Math.pow(progress, 1.35) * (height - 56);

    // Area under curve
    const grad = ctx.createLinearGradient(0, endY, 0, height);
    if (crashed) {
      grad.addColorStop(0, 'rgba(239, 68, 68, 0.22)');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else if (cashedOut) {
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
      grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    } else {
      grad.addColorStop(0, 'rgba(14, 165, 233, 0.22)');
      grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    }

    ctx.beginPath();
    ctx.moveTo(24, height - 24);
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * progress;
      const x = 24 + t * (width - 64);
      const y = height - 24 - Math.pow(t, 1.35) * (height - 56);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(endX, height - 24);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Curve stroke
    ctx.beginPath();
    ctx.moveTo(24, height - 24);
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * progress;
      const x = 24 + t * (width - 64);
      const y = height - 24 - Math.pow(t, 1.35) * (height - 56);
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = crashed ? '#EF4444' : cashedOut ? '#10B981' : '#0EA5E9';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Marker node
    ctx.beginPath();
    ctx.arc(endX, endY, 5, 0, Math.PI * 2);
    ctx.fillStyle = crashed ? '#EF4444' : cashedOut ? '#10B981' : '#38BDF8';
    ctx.fill();
  };

  useEffect(() => {
    drawCanvas(1.0, false, false);
    return () => {
      liveActiveRef.current = false;
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, []);

  const runLiveFlightLoop = async () => {
    if (!liveActiveRef.current) return;

    try {
      const res = await fetch('/api/aviator/next-crash');
      const { multiplier: crashPoint } = (await res.json()) as { multiplier: number };

      const currentAnalysis = analysisRef.current;
      const shouldBet = currentAnalysis?.entrySignal === 'APOSTAR';
      const target = currentAnalysis?.targetCashout ?? 1.35;
      const stakeUsd = shouldBet
        ? Number(((aviatorBankroll * (currentAnalysis?.recommendedStakePct ?? 1)) / 100).toFixed(2))
        : 0;

      setLiveStatus('VOLANDO');
      let cashed = false;
      const startTime = performance.now();

      const frame = (now: number) => {
        if (!liveActiveRef.current) return;
        const elapsedSec = (now - startTime) / 1000;
        const currentMult = Number(Math.exp(0.18 * elapsedSec).toFixed(2));

        if (shouldBet && !cashed && currentMult >= target && crashPoint >= target) {
          cashed = true;
          setLiveStatus('COBRADO');
        }

        if (currentMult >= crashPoint) {
          setLiveMultiplier(crashPoint);
          setLiveStatus(cashed ? 'COBRADO' : 'CRASH');
          drawCanvas(crashPoint, !cashed, cashed);

          if (shouldBet && stakeUsd > 0) {
            const delta = cashed ? stakeUsd * (target - 1) : -stakeUsd;
            setSessionPnL((prev) => Number((prev + delta).toFixed(2)));
          }

          const newRound: AviatorRound = {
            id: `rd-${Date.now()}`,
            multiplier: crashPoint,
            timestamp: new Date().toISOString(),
            source: 'simulacion',
          };
          onUpdateRounds([...roundsRef.current.slice(-49), newRound]);

          setTimeout(() => {
            if (liveActiveRef.current) runLiveFlightLoop();
          }, 1200);
          return;
        }

        setLiveMultiplier(currentMult);
        drawCanvas(currentMult, false, cashed);
        animRef.current = requestAnimationFrame(frame);
      };

      animRef.current = requestAnimationFrame(frame);
    } catch {
      liveActiveRef.current = false;
      setLiveRunning(false);
    }
  };

  const toggleLiveSimulation = () => {
    if (liveRunning) {
      liveActiveRef.current = false;
      setLiveRunning(false);
      if (animRef.current) cancelAnimationFrame(animRef.current);
      setLiveStatus('IDLE');
    } else {
      liveActiveRef.current = true;
      setLiveRunning(true);
      runLiveFlightLoop();
    }
  };

  const handleAddManualRound = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(manualInput.replace(',', '.'));
    if (!Number.isFinite(val) || val < 1.0 || val > 500) return;
    const next: AviatorRound = {
      id: `man-${Date.now()}`,
      multiplier: Number(val.toFixed(2)),
      timestamp: new Date().toISOString(),
      source: 'manual',
    };
    onUpdateRounds([...rounds.slice(-49), next]);
    setManualInput('');
  };

  const handleRunMonteCarlo = async () => {
    setSimLoading(true);
    try {
      const res = await fetch('/api/aviator/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roundsCount: simRoundsCount,
          strategyMode: simStrategy,
          initialBankroll: aviatorBankroll,
          stakePct: simStrategy === 'BALANCEADO_DOBLE' ? 1.5 : 1.0,
          targetCashout: simTarget,
          stopLossPct: dailyStopLossPct,
        }),
      });
      const json = (await res.json()) as AviatorSimulationResult;
      setSimResult(json);
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-50">
            Predictor Matemático y Simulador de Aviator
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Evaluación de varianza sobre distribución matemática Pareto (P(M ≥ x) = 0.97/x). Los vuelos en vivo son simulaciones estadísticas para probar disciplina y Stop-Loss sin arriesgar dinero real; también puedes ingresar rondas reales o cargar tu historial CSV en Backtesting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111827] border border-slate-800">
            <button
              type="button"
              onClick={() => setSubMode('LIVE')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subMode === 'LIVE'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              En Vivo y Monte Carlo
            </button>
            <button
              type="button"
              onClick={() => {
                if (liveRunning) toggleLiveSimulation();
                setSubMode('BACKTEST');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subMode === 'BACKTEST'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Backtesting Histórico
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onAskAgent(
                `Analiza el historial actual de Aviator (${rounds
                  .slice(-10)
                  .map((r) => `${r.multiplier}x`)
                  .join(', ')}). Señal del modelo: ${analysis?.entrySignal}. ¿Debo apostar ahora o abstenerme para no perder capital?`,
              )
            }
            className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Bot className="w-4 h-4" />
            <span>Validar Entrada con Bot</span>
          </button>
        </div>
      </div>

      {subMode === 'BACKTEST' ? (
        <AviatorBacktestPanel
          aviatorBankroll={aviatorBankroll}
          dailyStopLossPct={dailyStopLossPct}
          currentLiveRounds={rounds}
          onAskAgent={onAskAgent}
        />
      ) : (
        <>
      {/* Top Split: Live Flight Simulator + Mathematical Verdict */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Canvas Flight Simulator (7 cols) */}
        <div className="xl:col-span-7 bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Simulador de Vuelo y Ejecución Disciplinada en Tiempo Real
              </h2>
              <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                Bankroll Asignado: ${aviatorBankroll.toLocaleString('en-US')} (15% del capital) · PnL Sesión:{' '}
                <span className={sessionPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                  {sessionPnL >= 0 ? '+' : ''}${sessionPnL.toFixed(2)}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleLiveSimulation}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  liveRunning
                    ? 'bg-red-500/20 border border-red-500/50 text-red-300 hover:bg-red-500/30'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                {liveRunning ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>Detener Prueba en Vivo</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Iniciar Prueba en Vivo</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSessionPnL(0)}
                aria-label="Reiniciar PnL"
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#0B111A]">
            <canvas
              ref={canvasRef}
              width={640}
              height={230}
              className="w-full h-56 block"
            />
            <div className="absolute top-4 left-5 pointer-events-none">
              <div
                className={`font-mono tabular-nums text-4xl font-bold tracking-tight ${
                  liveStatus === 'CRASH'
                    ? 'text-red-400'
                    : liveStatus === 'COBRADO'
                      ? 'text-emerald-400'
                      : 'text-slate-50'
                }`}
              >
                {liveMultiplier.toFixed(2)}x
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                {liveStatus === 'IDLE' && 'En espera de inicio'}
                {liveStatus === 'VOLANDO' &&
                  (analysis?.entrySignal === 'APOSTAR'
                    ? `Apuesta activa · Auto-cashout en ${analysis.targetCashout}x`
                    : 'Modo observación (Sin apuesta por filtro de seguridad)')}
                {liveStatus === 'COBRADO' && 'Retiro automático asegurado antes del crash'}
                {liveStatus === 'CRASH' && 'Vuelo finalizado'}
              </div>
            </div>
          </div>

          <ChartLegend
            title="Cómo leer la curva de vuelo"
            explanation="La curva representa cómo crece el multiplicador desde 1.00x durante cada ronda simulada. Cada vuelo es estadísticamente independiente; por eso el sistema prioriza retiros automáticos conservadores y se abstiene cuando detecta rachas de alta varianza o drawdown."
            items={[
              {
                colorClass: 'bg-sky-500',
                label: 'Curva azul (En vuelo)',
                meaning: 'El multiplicador sigue subiendo antes del punto de retiro o caída.',
                lineStyle: 'solid',
              },
              {
                colorClass: 'bg-emerald-500',
                label: 'Curva verde (Cobrado)',
                meaning: 'El retiro automático aseguró la ganancia antes del crash.',
                lineStyle: 'solid',
              },
              {
                colorClass: 'bg-red-500',
                label: 'Curva roja (Crash)',
                meaning: 'La ronda terminó antes de alcanzar el objetivo o en modo observación.',
                lineStyle: 'solid',
              },
            ]}
          />

          {/* Recent Multipliers Strip + Manual Entry */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">
                Historial Reciente ({rounds.length} rondas analizadas)
              </span>
              <form onSubmit={handleAddManualRound} className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="1.00"
                  max="500"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Ej: 1.84"
                  className="w-28 px-3 py-1.5 rounded-md bg-[#0B111A] border border-slate-800 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Registrar Ronda Real</span>
                </button>
              </form>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {rounds.slice(-18).map((r) => (
                <span
                  key={r.id}
                  className={`font-mono tabular-nums text-xs px-2 py-1 rounded bg-[#0B111A] border border-slate-800 ${
                    r.multiplier >= 5
                      ? 'text-emerald-400'
                      : r.multiplier >= 1.5
                        ? 'text-sky-300'
                        : 'text-red-400'
                  }`}
                >
                  {r.multiplier.toFixed(2)}x
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Mathematical Signal & Strategy Mode (5 cols) */}
        <div className="xl:col-span-5 bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-800 pb-4">
            <div className="text-xs text-slate-400">Decisión Algorítmica en Vivo</div>
            <div className="mt-1.5 flex items-center gap-2.5">
              {analysis?.entrySignal === 'APOSTAR' && (
                <>
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                  <span className="font-display text-xl font-semibold text-emerald-400">
                    APOSTAR — Ventana Segura
                  </span>
                </>
              )}
              {analysis?.entrySignal === 'ESPERAR' && (
                <>
                  <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" />
                  <span className="font-display text-xl font-semibold text-amber-400">
                    ESPERAR — Abstención Táctica
                  </span>
                </>
              )}
              {(!analysis || analysis.entrySignal === 'DETENER') && (
                <>
                  <ShieldX className="w-6 h-6 text-red-400 shrink-0" />
                  <span className="font-display text-xl font-semibold text-red-400">
                    DETENER — Protección Stop-Loss
                  </span>
                </>
              )}
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            {analysis?.mathematicalNote ?? 'Cargando análisis estadístico...'}
          </p>

          <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-800/80 text-xs">
            <div>
              <div className="text-slate-400">Modo Activo</div>
              <div className="mt-1 font-mono tabular-nums font-semibold text-slate-100">
                {analysis?.recommendedMode === 'BALANCEADO_DOBLE'
                  ? 'Doble (1.40x + 2.40x)'
                  : analysis?.recommendedMode === 'CONSERVADOR_1_35X'
                    ? 'Conservador (1.35x)'
                    : 'Abstención (0%)'}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Prob. Acierto Teórica</div>
              <div className="mt-1 font-mono tabular-nums font-semibold text-sky-400">
                {analysis?.estimatedWinProbPct ?? 0}%
              </div>
            </div>
            <div>
              <div className="text-slate-400">Caídas &lt;1.50x (Emp. vs Teórica)</div>
              <div className="mt-1 font-mono tabular-nums font-medium text-slate-200">
                {analysis?.earlyCrashRatePct ?? 0}% vs {analysis?.theoreticalUnder150Pct ?? 35.3}%
              </div>
            </div>
            <div>
              <div className="text-slate-400">Stake Seguro Sugerido</div>
              <div className="mt-1 font-mono tabular-nums font-semibold text-emerald-400">
                {analysis?.recommendedStakePct ?? 0}% (${((aviatorBankroll * (analysis?.recommendedStakePct ?? 0)) / 100).toFixed(2)})
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-300">
              Lista de Verificación Pre-Apuesta
            </div>
            {(analysis?.safetyChecklist ?? []).map((item) => (
              <div key={item.label} className="flex items-start gap-2.5 text-xs">
                {item.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldX className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-medium text-slate-200">{item.label}</div>
                  <div className="text-slate-400">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Monte Carlo Backtest & Precision Simulation Engine */}
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Pruebas de Simulación Monte Carlo (Validación de Precisión)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Ejecuta miles de rondas estocásticas con filtro anti-tilt y Stop-Loss ({dailyStopLossPct}% / drawdown actual {currentDrawdownPct}%) antes de arriesgar dinero real.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={simStrategy}
              onChange={(e) => {
                const mode = e.target.value as AviatorMode;
                setSimStrategy(mode);
                if (mode === 'CONSERVADOR_1_35X') setSimTarget(1.35);
                if (mode === 'BALANCEADO_DOBLE') setSimTarget(1.4);
              }}
              aria-label="Modo de estrategia para simulación"
              className="px-3 py-2 rounded-lg bg-[#0B111A] border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <option value="CONSERVADOR_1_35X">Conservador (1.35x)</option>
              <option value="BALANCEADO_DOBLE">Balanceado Doble (1.40x + 2.40x)</option>
            </select>

            <select
              value={simRoundsCount}
              onChange={(e) => setSimRoundsCount(Number(e.target.value))}
              aria-label="Cantidad de rondas a simular"
              className="px-3 py-2 rounded-lg bg-[#0B111A] border border-slate-800 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <option value={500}>500 rondas</option>
              <option value={1000}>1,000 rondas</option>
              <option value={2500}>2,500 rondas</option>
              <option value={5000}>5,000 rondas</option>
            </select>

            <button
              type="button"
              onClick={handleRunMonteCarlo}
              disabled={simLoading}
              className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {simLoading ? 'Simulando...' : 'Ejecutar Simulación'}
            </button>
          </div>
        </div>

        {simResult ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7">
              <EquityCurveSvg
                points={simResult.equityCurve}
                initialBankroll={simResult.initialBankroll}
              />
              <ChartLegend
                title="Cómo leer la simulación Monte Carlo"
                explanation="Esta gráfica muestra cómo evoluciona tu bankroll a lo largo de cientos o miles de rondas simuladas. Si la línea termina por encima de la línea punteada hubo ganancia neta en esa muestra; si baja, demuestra por qué el límite de Stop-Loss diario es indispensable en juegos con ventaja matemática de la casa (3%)."
                items={[
                  {
                    colorClass: 'bg-emerald-500',
                    label: 'Línea verde (Sobre el capital)',
                    meaning: 'El balance simulado cerró por encima del bankroll inicial.',
                    lineStyle: 'solid',
                  },
                  {
                    colorClass: 'bg-red-500',
                    label: 'Línea roja (Bajo el capital)',
                    meaning: 'La varianza de la muestra terminó con pérdida respecto al inicio.',
                    lineStyle: 'solid',
                  },
                  {
                    colorClass: 'bg-slate-400',
                    label: 'Línea punteada (Base)',
                    meaning: 'Nivel de tu bankroll inicial antes de empezar las rondas simuladas.',
                    lineStyle: 'dashed',
                  },
                ]}
              />
            </div>
            <div className="lg:col-span-5 grid grid-cols-2 gap-x-6 gap-y-5 text-xs">
              <div className="pt-1 border-t border-slate-800">
                <div className="text-slate-400 mt-2">Balance Final Simulado</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100">
                  ${simResult.finalBankroll.toLocaleString('en-US')}
                </div>
                <div
                  className={`font-mono tabular-nums mt-0.5 ${
                    simResult.roiPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  ROI: {simResult.roiPct >= 0 ? '+' : ''}
                  {simResult.roiPct}%
                </div>
              </div>

              <div className="pt-1 border-t border-slate-800">
                <div className="text-slate-400 mt-2">Precisión Empírica</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-sky-400">
                  {simResult.precisionIndexPct}%
                </div>
                <div className="text-slate-400 font-mono tabular-nums mt-0.5">
                  Acierto: {simResult.winRatePct}%
                </div>
              </div>

              <div className="pt-1 border-t border-slate-800">
                <div className="text-slate-400 mt-2">Max Drawdown</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-amber-400">
                  -{simResult.maxDrawdownPct}%
                </div>
                <div className="text-slate-400 mt-0.5">Protegido por Stop-Loss</div>
              </div>

              <div className="pt-1 border-t border-slate-800">
                <div className="text-slate-400 mt-2">Riesgo de Ruina</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-emerald-400">
                  {simResult.ruinProbabilityPct}%
                </div>
                <div className="text-slate-400 mt-0.5">Sobre {simResult.roundsCount} rondas</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center text-sm text-slate-400">
            Haz clic en <strong className="text-slate-200">Ejecutar Simulación</strong> para validar la precisión estadística y el drawdown esperado de la estrategia seleccionada.
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
