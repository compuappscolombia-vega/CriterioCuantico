import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import ChartLegend from './ChartLegend.tsx';
import type {
  AviatorAnalysis,
  CryptoMarketResponse,
  OddsAlert,
  SportsEvent,
  WorkspaceTab,
} from '../types.ts';

interface RiskDashboardViewProps {
  capitalUsd: number;
  dailyStopLossPct: number;
  currentDrawdownPct: number;
  onChangeDrawdown: (pct: number) => void;
  cryptoData: CryptoMarketResponse | null;
  sportsEvents: SportsEvent[];
  oddsAlerts: OddsAlert[];
  aviatorAnalysis: AviatorAnalysis | null;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onAskAgent: (prompt: string) => void;
  cautionFactor?: number;
}

export default function RiskDashboardView({
  capitalUsd,
  dailyStopLossPct,
  currentDrawdownPct,
  onChangeDrawdown,
  cryptoData,
  sportsEvents,
  oddsAlerts,
  aviatorAnalysis,
  onNavigateTab,
  onAskAgent,
  cautionFactor = 1.0,
}: RiskDashboardViewProps) {
  const emergencyLock = currentDrawdownPct >= dailyStopLossPct;
  const cryptoAllocated = cryptoData?.totalAllocatedUsd ?? 0;
  const sportsAllocated = sportsEvents
    .filter((e) => e.verdict === 'APOSTAR_VIABLE')
    .reduce((acc, e) => acc + e.recommendedStakeUsd, 0);
  const aviatorAllocated = aviatorAnalysis?.recommendedStakeUsd ?? 0;

  const totalCommitted = cryptoAllocated + sportsAllocated + aviatorAllocated;
  const liquidityReserve = Math.max(0, capitalUsd - totalCommitted);
  const reservePct = capitalUsd > 0 ? (liquidityReserve / capitalUsd) * 100 : 100;
  const var95Usd = cryptoData?.portfolioVar95Usd ?? Number((capitalUsd * 0.018).toFixed(2));
  const stopLossUsd = Number(((capitalUsd * dailyStopLossPct) / 100).toFixed(2));
  const drawdownUsd = Number(((capitalUsd * currentDrawdownPct) / 100).toFixed(2));

  const viableCryptoCount =
    cryptoData?.assets.filter((a) => a.verdict === 'VIABLE').length ?? 0;
  const viableSportsCount = sportsEvents.filter(
    (e) => e.verdict === 'APOSTAR_VIABLE',
  ).length;

  const exposureBars = [
    {
      label: 'Criptoactivos (Spot / Tendencia)',
      usd: cryptoAllocated,
      pct: capitalUsd > 0 ? (cryptoAllocated / capitalUsd) * 100 : 0,
      color: 'bg-sky-500',
      tab: 'cripto' as WorkspaceTab,
    },
    {
      label: 'BetPlay y WPlay (EV+)',
      usd: sportsAllocated,
      pct: capitalUsd > 0 ? (sportsAllocated / capitalUsd) * 100 : 0,
      color: 'bg-emerald-500',
      tab: 'deportes' as WorkspaceTab,
    },
    {
      label: 'Aviator (Unidad Activa)',
      usd: aviatorAllocated,
      pct: capitalUsd > 0 ? (aviatorAllocated / capitalUsd) * 100 : 0,
      color: 'bg-amber-500',
      tab: 'aviator' as WorkspaceTab,
    },
    {
      label: 'Reserva Protegida (Liquidez USDT)',
      usd: liquidityReserve,
      pct: reservePct,
      color: 'bg-slate-600',
      tab: 'riesgo' as WorkspaceTab,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-50">
            Panel de Control de Riesgo en Tiempo Real
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Supervisión unificada de capital inicial, Value at Risk (VaR 95%), exposición por vertical y bloqueos automáticos de protección.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onAskAgent(
              'Audita mi estado global de riesgo actual, exposición en cripto, apuestas BetPlay/WPlay y Aviator, e indícame si debo ajustar el capital o detener alguna vertical.',
            )
          }
          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          Auditar Portafolio Completo
        </button>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400">Capital Total Protegido</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-50">
            ${capitalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums">
            Reserva líquida: {reservePct.toFixed(1)}% · ${(liquidityReserve).toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400">Estado del Circuito de Protección</div>
          <div className="mt-2 flex items-center gap-2">
            {emergencyLock ? (
              <>
                <ShieldX className="w-5 h-5 text-red-400 shrink-0" />
                <span className="font-display text-lg font-semibold text-red-400">
                  Bloqueo Activo
                </span>
              </>
            ) : currentDrawdownPct >= dailyStopLossPct * 0.7 ? (
              <>
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                <span className="font-display text-lg font-semibold text-amber-400">
                  Zona de Precaución
                </span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <span className="font-display text-lg font-semibold text-emerald-400">
                  Operación Nominal
                </span>
              </>
            )}
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums">
            Drawdown: {currentDrawdownPct.toFixed(1)}% / Límite {dailyStopLossPct.toFixed(1)}% (-${stopLossUsd.toFixed(0)})
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400">Value at Risk Diario (VaR 95%)</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-50">
            -${var95Usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums">
            Sharpe Portafolio: {cryptoData?.portfolioSharpe ?? 1.45} · Desviación controlada
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400">Oportunidades Viables Validadas</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-50">
            {viableCryptoCount + viableSportsCount + (aviatorAnalysis?.entrySignal === 'APOSTAR' ? 1 : 0)}
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums">
            {viableCryptoCount} Cripto · {viableSportsCount} BetPlay/WPlay · Aviator {aviatorAnalysis?.entrySignal ?? 'ESPERAR'}
          </div>
        </div>
      </div>

      {/* Main Split: Exposure & Circuit Breaker Controls + Live Alerts Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 columns: Exposure Allocation & Risk Guard */}
        <div className="xl:col-span-7 bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Distribución de Exposición y Criterio de Kelly
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Asignación máxima recomendada para proteger el capital inicial ante rachas de varianza.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              Comprometido: ${totalCommitted.toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </span>
          </div>

          <div className="space-y-4">
            {exposureBars.map((bar) => (
              <div key={bar.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateTab(bar.tab)}
                    className="text-slate-200 hover:text-sky-400 transition-colors flex items-center gap-1 font-medium"
                  >
                    <span>{bar.label}</span>
                    {bar.tab !== 'riesgo' && <ArrowUpRight className="w-3.5 h-3.5" />}
                  </button>
                  <span className="font-mono tabular-nums text-slate-300">
                    ${bar.usd.toLocaleString('en-US', { maximumFractionDigits: 0 })} · {bar.pct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden">
                  <div
                    className={`h-full ${bar.color} transition-all duration-300`}
                    style={{ width: `${Math.min(100, Math.max(1.5, bar.pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <ChartLegend
            title="Cómo leer estas barras e indicadores"
            explanation={`Las barras muestran cómo se reparte tu capital total para no arriesgar demasiado en un solo frente. Además, tu factor de cautela aprendido está en ${cautionFactor.toFixed(2)}x (valores mayores a 1.00x reducen automáticamente el tamaño de exposición cuando detecta fallos en la Memoria 3D).`}
            items={[
              {
                colorClass: 'bg-sky-500',
                label: 'Criptoactivos',
                meaning: 'Capital asignado a operaciones spot que pasaron los filtros de tendencia y R/B ≥ 1:2.',
                lineStyle: 'dot',
              },
              {
                colorClass: 'bg-emerald-500',
                label: 'BetPlay y WPlay',
                meaning: 'Fracción dedicada solo a selecciones con valor esperado positivo (EV+ ≥ 3%).',
                lineStyle: 'dot',
              },
              {
                colorClass: 'bg-amber-500',
                label: 'Aviator',
                meaning: 'Unidad máxima permitida dentro del bankroll aislado (0% si la señal es esperar o detener).',
                lineStyle: 'dot',
              },
              {
                colorClass: 'bg-slate-500',
                label: 'Reserva Protegida',
                meaning: 'Liquidez en USDT que permanece fuera de riesgo para amortiguar rachas negativas.',
                lineStyle: 'dot',
              },
            ]}
          />

          {/* Drawdown Stress Test Slider */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium text-slate-200">
                  Simulador de Drawdown de Sesión (Prueba de Stop-Loss)
                </h3>
                <p className="text-xs text-slate-400">
                  Ajusta el drawdown acumulado del día para verificar cómo el sistema bloquea entradas riesgosas al alcanzar -{dailyStopLossPct.toFixed(1)}%.
                </p>
              </div>
              <span className="font-mono tabular-nums text-sm font-semibold text-slate-100">
                -{currentDrawdownPct.toFixed(1)}% (-${drawdownUsd.toFixed(0)})
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={currentDrawdownPct}
              onChange={(e) => onChangeDrawdown(Number(e.target.value))}
              className="w-full accent-sky-500 cursor-pointer"
              aria-label="Simulador de drawdown diario"
            />
            {emergencyLock && (
              <div className="p-3 rounded-lg bg-red-950/35 border border-red-800/60 text-xs text-red-200 flex items-start gap-2.5">
                <ShieldX className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>
                  Límite de Stop-Loss diario alcanzado ({currentDrawdownPct.toFixed(1)}% ≥ {dailyStopLossPct.toFixed(1)}%). El Bot Agéntico y el predictor Aviator bloquean automáticamente nuevas apuestas hasta el reinicio de sesión.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right 5 columns: Unified Real-Time Alerts Feed */}
        <div className="xl:col-span-5 bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Alertas de Mercado y Cuotas en Vivo
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Movimientos significativos pre-evento en BetPlay / WPlay y filtros de riesgo.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('deportes')}
              className="text-xs text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap"
            >
              Ver todas
            </button>
          </div>

          {oddsAlerts.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              Monitoreando líneas de BetPlay y WPlay. Las variaciones superiores al 3.0% aparecerán aquí.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {oddsAlerts.slice(0, 5).map((alert) => (
                <div key={alert.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200 truncate">
                      {alert.matchLabel}
                    </span>
                    <span
                      className={`font-mono tabular-nums font-medium whitespace-nowrap ${
                        alert.severity === 'CRITICA'
                          ? 'text-emerald-400'
                          : alert.severity === 'ALTA'
                            ? 'text-amber-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {alert.bookmaker} · {alert.deltaPct > 0 ? '+' : ''}
                      {alert.deltaPct}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {alert.message}
                  </p>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    {new Date(alert.timestamp).toLocaleTimeString('es-CO', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}{' '}
                    · EV {alert.evPct > 0 ? '+' : ''}
                    {alert.evPct}%
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quick Viability Summary Strip */}
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-300">
              Resumen Rápido de Viabilidad Actual
            </div>
            <div className="grid grid-cols-3 divide-x divide-slate-800 text-xs">
              <button
                type="button"
                onClick={() => onNavigateTab('cripto')}
                className="pr-3 py-1.5 text-left hover:text-sky-300 transition-colors"
              >
                <div className="text-slate-400">Cripto</div>
                <div className="mt-1 font-mono tabular-nums font-semibold text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {viableCryptoCount} Viables
                </div>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('deportes')}
                className="px-3 py-1.5 text-left hover:text-sky-300 transition-colors"
              >
                <div className="text-slate-400">Deportes</div>
                <div className="mt-1 font-mono tabular-nums font-semibold text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {viableSportsCount} EV+
                </div>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('aviator')}
                className="pl-3 py-1.5 text-left hover:text-sky-300 transition-colors"
              >
                <div className="text-slate-400">Aviator</div>
                <div
                  className={`mt-1 font-mono tabular-nums font-semibold ${
                    aviatorAnalysis?.entrySignal === 'APOSTAR'
                      ? 'text-emerald-400'
                      : aviatorAnalysis?.entrySignal === 'DETENER'
                        ? 'text-red-400'
                        : 'text-amber-400'
                  }`}
                >
                  {aviatorAnalysis?.entrySignal ?? 'ESPERAR'}
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
