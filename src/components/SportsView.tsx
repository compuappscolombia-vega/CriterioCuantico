import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  ShieldX,
} from 'lucide-react';
import ChartLegend from './ChartLegend.tsx';
import type { OddsAlert, OddsPoint, SportsEvent } from '../types.ts';

interface SportsViewProps {
  events: SportsEvent[];
  alerts: OddsAlert[];
  sseConnected: boolean;
  onAskAgent: (prompt: string) => void;
}

function OddsMovementChart({ history }: { history: OddsPoint[] }) {
  if (history.length < 2) return null;
  const allOdds = history.flatMap((p) => [p.betplay, p.wplay]);
  const min = Math.min(...allOdds) - 0.03;
  const max = Math.max(...allOdds) + 0.03;
  const span = Math.max(0.05, max - min);
  const w = 420;
  const h = 120;

  const toPoints = (key: 'betplay' | 'wplay') =>
    history
      .map((p, idx) => {
        const x = 12 + (idx / (history.length - 1)) * (w - 24);
        const y = h - 16 - ((p[key] - min) / span) * (h - 28);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Evolución de Cuota Pre-Partido</span>
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span className="text-sky-400">— BetPlay</span>
          <span className="text-emerald-400">— WPlay</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-32 bg-[#0B111A] rounded-lg border border-slate-800/80">
        <polyline
          fill="none"
          stroke="#0EA5E9"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={toPoints('betplay')}
        />
        <polyline
          fill="none"
          stroke="#10B981"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={toPoints('wplay')}
        />
      </svg>
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
        <span>{history[0]?.time}</span>
        <span>{history[Math.floor(history.length / 2)]?.time}</span>
        <span>{history[history.length - 1]?.time}</span>
      </div>
    </div>
  );
}

export default function SportsView({
  events,
  alerts,
  sseConnected,
  onAskAgent,
}: SportsViewProps) {
  const [filter, setFilter] = useState<'TODOS' | 'VIABLE'>('TODOS');
  const [selectedId, setSelectedId] = useState<string>(events[0]?.id ?? '');

  const visibleEvents =
    filter === 'VIABLE'
      ? events.filter((e) => e.verdict === 'APOSTAR_VIABLE')
      : events;

  const selectedEvent =
    events.find((e) => e.id === selectedId) ?? events[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-50">
            Predicciones Deportivas en BetPlay y WPlay
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Análisis técnico basado en xG, forma reciente, bajas y detección de valor esperado positivo (EV+). Cuotas mostradas como referencia de simulación en vivo; usa el Bot Agéntico para verificar noticias, lesiones y contexto real en la web antes de apostar.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
            <span
              className={`w-2 h-2 rounded-full ${
                sseConnected ? 'bg-emerald-400' : 'bg-slate-500'
              }`}
            />
            <span>{sseConnected ? 'Stream de cuotas activo' : 'Conectando stream...'}</span>
          </div>
        </div>
      </div>

      {/* Main Layout: Events List + Detail & Live Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Events Table & Selected Match Technical Breakdown */}
        <div className="xl:col-span-7 space-y-6">
          <div className="bg-[#111827] border border-slate-800/90 rounded-xl overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Mercados Auditados (BetPlay vs WPlay)
              </h2>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B111A] border border-slate-800">
                <button
                  type="button"
                  onClick={() => setFilter('TODOS')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filter === 'TODOS'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Todos ({events.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('VIABLE')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filter === 'VIABLE'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Solo EV+ ({events.filter((e) => e.verdict === 'APOSTAR_VIABLE').length})
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-800/80">
              {visibleEvents.map((ev) => {
                const isSelected = selectedEvent?.id === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedId(ev.id)}
                    className={`w-full text-left px-6 py-4 transition-colors block ${
                      isSelected ? 'bg-slate-800/50' : 'hover:bg-slate-800/25'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs text-slate-400">
                          {ev.league} · {ev.kickoffLabel}
                        </div>
                        <div className="mt-0.5 font-display text-base font-semibold text-slate-100">
                          {ev.homeTeam} vs {ev.awayTeam}
                        </div>
                        <div className="mt-1 text-xs text-sky-400">
                          {ev.selection}
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-start sm:items-end justify-between gap-1.5 shrink-0">
                        <div className="font-mono tabular-nums text-xs text-slate-300">
                          BetPlay <strong className="text-slate-100">{ev.betplayOdds.toFixed(2)}</strong> · WPlay{' '}
                          <strong className="text-slate-100">{ev.wplayOdds.toFixed(2)}</strong>
                        </div>
                        <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
                          <span
                            className={
                              ev.expectedValuePct >= 3
                                ? 'text-emerald-400 font-semibold'
                                : ev.expectedValuePct > 0
                                  ? 'text-amber-400'
                                  : 'text-red-400'
                            }
                          >
                            EV {ev.expectedValuePct > 0 ? '+' : ''}
                            {ev.expectedValuePct}%
                          </span>
                          {ev.verdict === 'APOSTAR_VIABLE' && (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Viable · {ev.bestBookmaker}
                            </span>
                          )}
                          {ev.verdict === 'MONITOREAR' && (
                            <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Monitorear
                            </span>
                          )}
                          {ev.verdict === 'NO_APOSTAR' && (
                            <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                              <ShieldX className="w-3.5 h-3.5" />
                              No Apostar
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Match Deep Technical Analysis */}
          {selectedEvent && (
            <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="text-xs text-slate-400">
                    {selectedEvent.venue} · {selectedEvent.marketName}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-50 mt-0.5">
                    {selectedEvent.homeTeam} vs {selectedEvent.awayTeam}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAskAgent(
                      `Realiza un dictamen técnico completo para "${selectedEvent.homeTeam} vs ${selectedEvent.awayTeam}" en el mercado "${selectedEvent.selection}". BetPlay paga ${selectedEvent.betplayOdds} y WPlay ${selectedEvent.wplayOdds}. ¿Es financieramente viable entrar ahora y cuánto capital exacto asignar?`,
                    )
                  }
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Bot className="w-4 h-4" />
                  <span>Analizar Partido con Bot</span>
                </button>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                {selectedEvent.technicalSummary}
              </p>

              {/* Stake & Expected Value Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-slate-800/80">
                <div>
                  <div className="text-xs text-slate-400">Mejor Casa / Cuota</div>
                  <div className="mt-1 font-mono tabular-nums text-base font-semibold text-sky-400">
                    {selectedEvent.bestBookmaker} · {selectedEvent.bestOdds.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Prob. Modelo vs Casa</div>
                  <div className="mt-1 font-mono tabular-nums text-base font-medium text-slate-100">
                    {selectedEvent.modelProbPct}% vs {selectedEvent.impliedProbPct}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Stake Kelly Seguro</div>
                  <div className="mt-1 font-mono tabular-nums text-base font-semibold text-emerald-400">
                    {selectedEvent.kellyStakePct}% (${selectedEvent.recommendedStakeUsd})
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Riesgo Máximo Evento</div>
                  <div className="mt-1 font-mono tabular-nums text-base font-medium text-slate-200">
                    ${selectedEvent.maxLossLimitUsd}
                  </div>
                </div>
              </div>

              {/* Team Metrics & Player History */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-slate-300">
                    Patrones Estadísticos y Condiciones
                  </h4>
                  <div className="space-y-1.5 text-xs text-slate-400">
                    <div className="flex justify-between">
                      <span>xG Promedio (Local / Visitante)</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {selectedEvent.stats.homeXg} / {selectedEvent.stats.awayXg}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Racha Reciente</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {selectedEvent.stats.homeForm} vs {selectedEvent.stats.awayForm}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Días de Descanso</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {selectedEvent.stats.restDaysHome}d vs {selectedEvent.stats.restDaysAway}d
                      </span>
                    </div>
                    <p className="pt-1 text-slate-400 leading-relaxed">
                      {selectedEvent.stats.h2hSummary} {selectedEvent.stats.conditionNote}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-slate-300">
                    Historial de Jugadores Clave y Bajas
                  </h4>
                  <div className="space-y-2.5">
                    {selectedEvent.keyPlayers.map((player) => (
                      <div key={player.name} className="text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-200">
                            {player.name} ({player.team})
                          </span>
                          <span
                            className={`font-medium whitespace-nowrap ${
                              player.status === 'Titular Confirmado'
                                ? 'text-emerald-400'
                                : player.status === 'Duda Médica'
                                  ? 'text-amber-400'
                                  : 'text-red-400'
                            }`}
                          >
                            {player.status}
                          </span>
                        </div>
                        <div className="text-slate-400">
                          {player.role} · {player.impactNote}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <OddsMovementChart history={selectedEvent.oddsHistory} />
              <ChartLegend
                title="Cómo leer la gráfica de cuotas"
                explanation="Esta gráfica muestra cómo cambia lo que paga cada casa antes del partido. Si una línea sube, la casa paga más dinero por el mismo resultado (posible oportunidad EV+ si tu probabilidad real sigue siendo alta). Si baja, el mercado confía más en ese resultado."
                items={[
                  {
                    colorClass: 'bg-sky-500',
                    label: 'Línea azul (BetPlay)',
                    meaning: 'Evolución de la cuota decimal ofrecida en BetPlay durante las últimas actualizaciones.',
                    lineStyle: 'solid',
                  },
                  {
                    colorClass: 'bg-emerald-500',
                    label: 'Línea verde (WPlay)',
                    meaning: 'Evolución paralela en WPlay para comparar cuál casa entrega mayor retorno.',
                    lineStyle: 'solid',
                  },
                  {
                    colorClass: 'bg-amber-400',
                    label: 'Prob. Modelo vs Casa',
                    meaning: 'La probabilidad implícita es 100 / cuota. Si la del modelo es mayor, existe ventaja estadística.',
                    lineStyle: 'dot',
                  },
                  {
                    colorClass: 'bg-slate-400',
                    label: 'EV+ y Stake Kelly',
                    meaning: 'EV+ ≥ 3% indica expectativa positiva teórica; Kelly calcula el porcentaje seguro a arriesgar.',
                    lineStyle: 'dot',
                  },
                ]}
              />
            </div>
          )}
        </div>

        {/* Right 5 cols: Real-Time Odds Movement Alerts */}
        <div className="xl:col-span-5 bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-400" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Alertas de Cambio de Cuotas
              </h2>
            </div>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              Umbral ≥ ±3.0%
            </span>
          </div>

          <p className="text-xs text-slate-400">
            Notificaciones en tiempo real cuando BetPlay o WPlay ajustan sus líneas antes del pitazo inicial y modifican el valor esperado.
          </p>

          <div className="divide-y divide-slate-800/80 max-h-[640px] overflow-y-auto pr-1">
            {alerts.map((alert) => (
              <div key={alert.id} className="py-3.5 first:pt-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-100">
                    {alert.matchLabel}
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold whitespace-nowrap ${
                      alert.severity === 'CRITICA'
                        ? 'text-emerald-400'
                        : alert.severity === 'ALTA'
                          ? 'text-amber-400'
                          : 'text-red-400'
                    }`}
                  >
                    {alert.bookmaker} · {alert.oldOdds.toFixed(2)} → {alert.newOdds.toFixed(2)} ({alert.deltaPct > 0 ? '+' : ''}
                    {alert.deltaPct}%)
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {alert.message}
                </p>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                  <span>{alert.market}</span>
                  <span>
                    {new Date(alert.timestamp).toLocaleTimeString('es-CO', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
