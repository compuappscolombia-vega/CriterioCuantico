import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  RefreshCw,
  ShieldX,
} from 'lucide-react';
import ChartLegend from './ChartLegend.tsx';
import type { CryptoAsset, CryptoMarketResponse } from '../types.ts';

interface CryptoViewProps {
  data: CryptoMarketResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onAskAgent: (prompt: string) => void;
}

function SparklineSvg({ values, positive }: { values: number[]; positive: boolean }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.0001, max - min);
  const w = 96;
  const h = 28;
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / span) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline
        fill="none"
        stroke={positive ? '#10B981' : '#EF4444'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export default function CryptoView({
  data,
  loading,
  onRefresh,
  onAskAgent,
}: CryptoViewProps) {
  const [filter, setFilter] = useState<'TODOS' | 'VIABLE' | 'ESPERAR'>('TODOS');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTC');

  const assets = data?.assets ?? [];
  const filteredAssets = assets.filter((a) => {
    if (filter === 'VIABLE') return a.verdict === 'VIABLE';
    if (filter === 'ESPERAR') return a.verdict !== 'VIABLE';
    return true;
  });

  const selectedAsset: CryptoAsset | undefined =
    assets.find((a) => a.symbol === selectedSymbol) ?? assets[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-50">
            Gestión Cuantitativa de Criptoactivos
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Estrategias algorítmicas validadas con RSI(14), EMA(20/50), Ratio de Sharpe, VaR 95% y Criterio de Kelly Fraccional. Solo se recomiendan entradas financieramente viables.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto">
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            Fuente: {data?.feedProvider || (data?.feedSource === 'live' ? 'Mercado en vivo' : 'Serie cuantitativa base')}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Portfolio KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400">Capital Asignado Recomendado</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-50">
            ${(data?.totalAllocatedUsd ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 font-mono tabular-nums">
            Reserva USDT: ${(data?.reserveUsd ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400">Sharpe Ratio Esperado</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-emerald-400">
            {data?.portfolioSharpe ?? 1.45}
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Retorno ajustado por volatilidad
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400">Riesgo Diario Máximo (VaR 95%)</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-50">
            -${(data?.portfolioVar95Usd ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Confianza estadística al 95%
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-5">
          <div className="text-xs text-slate-400">Filtro de Viabilidad</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-sky-400">
            {assets.filter((a) => a.verdict === 'VIABLE').length} / {assets.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Exigen relación R/B ≥ 1:2.0
          </div>
        </div>
      </div>

      {/* Quantitative Assets Table */}
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Radar Cuantitativo y Asignación de Capital
          </h2>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B111A] border border-slate-800 self-start sm:self-auto">
            {(
              [
                { id: 'TODOS', label: 'Todos' },
                { id: 'VIABLE', label: 'Solo Viables' },
                { id: 'ESPERAR', label: 'En Espera / Bloqueados' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400 font-medium">
                <th className="py-3 px-6">Activo</th>
                <th className="py-3 px-4 text-right">Precio USD</th>
                <th className="py-3 px-4 text-right">24h</th>
                <th className="py-3 px-4 text-right">RSI (14)</th>
                <th className="py-3 px-4 text-right">Sharpe</th>
                <th className="py-3 px-4 text-right">R / B</th>
                <th className="py-3 px-4 text-right">Kelly %</th>
                <th className="py-3 px-4 text-right">Asignación</th>
                <th className="py-3 px-4">Tendencia</th>
                <th className="py-3 px-6">Veredicto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {filteredAssets.map((asset) => {
                const isSelected = selectedAsset?.symbol === asset.symbol;
                return (
                  <tr
                    key={asset.symbol}
                    onClick={() => setSelectedSymbol(asset.symbol)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-slate-800/50' : 'hover:bg-slate-800/30'
                    }`}
                  >
                    <td className="py-3.5 px-6">
                      <div className="font-medium text-slate-100">{asset.symbol}</div>
                      <div className="text-xs text-slate-400">{asset.name}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-100">
                      ${asset.priceUsd.toLocaleString('en-US')}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono tabular-nums ${
                        asset.change24hPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {asset.change24hPct >= 0 ? '+' : ''}
                      {asset.change24hPct}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-300">
                      {asset.rsi14}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-300">
                      {asset.sharpeRatio}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-300">
                      1:{asset.riskRewardRatio}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-sky-400">
                      {asset.kellyFractionPct}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-100">
                      ${asset.suggestedUsd.toLocaleString('en-US')}
                    </td>
                    <td className="py-3.5 px-4">
                      <SparklineSvg
                        values={asset.sparkline}
                        positive={asset.change24hPct >= 0}
                      />
                    </td>
                    <td className="py-3.5 px-6">
                      {asset.verdict === 'VIABLE' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Viable ({asset.viabilityScore}/100)
                        </span>
                      )}
                      {asset.verdict === 'ESPERAR' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          Esperar ({asset.viabilityScore}/100)
                        </span>
                      )}
                      {asset.verdict === 'RIESGO_ALTO' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400 whitespace-nowrap">
                          <ShieldX className="w-3.5 h-3.5 shrink-0" />
                          No Viable ({asset.viabilityScore}/100)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-6 pb-5">
          <ChartLegend
            title="Cómo leer la tabla y las minigráficas"
            explanation="Cada minigráfica (Sparkline) muestra la trayectoria reciente del precio en las últimas velas para identificar de un vistazo si el impulso sube o baja. El modelo solo aprueba un activo como Viable cuando su tendencia, fuerza relativa y relación Riesgo/Beneficio cumplen los criterios mínimos de seguridad."
            items={[
              {
                colorClass: 'bg-emerald-500',
                label: 'Curva verde (Alcista)',
                meaning: 'El precio del activo subió en el periodo mostrado y mantiene momentum favorable.',
                lineStyle: 'solid',
              },
              {
                colorClass: 'bg-red-500',
                label: 'Curva roja (Bajista)',
                meaning: 'El precio retrocedió recientemente; exige cautela antes de abrir posición.',
                lineStyle: 'solid',
              },
              {
                colorClass: 'bg-sky-400',
                label: 'RSI(14) y R/B',
                meaning: 'RSI mide si está sobrecomprado (>70) o sobrevendido (<30). R/B 1:2 significa buscar ganar $2 por cada $1 arriesgado.',
                lineStyle: 'dot',
              },
              {
                colorClass: 'bg-slate-400',
                label: 'Sharpe, Kelly % y VaR 95%',
                meaning: 'Sharpe evalúa retorno frente a riesgo; Kelly indica qué % máximo invertir; VaR 95% estima la pérdida diaria en un día difícil.',
                lineStyle: 'dot',
              },
            ]}
          />
        </div>
      </div>

      {/* Selected Asset Technical Strategy Deep-Dive */}
      {selectedAsset && (
        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="text-xs text-slate-400 font-mono tabular-nums">
                {selectedAsset.symbol}/USDT · {selectedAsset.strategyName}
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-50 mt-0.5">
                Plan de Ejecución y Protección para {selectedAsset.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                onAskAgent(
                  `Evalúa en profundidad si es financieramente viable invertir en ${selectedAsset.name} (${selectedAsset.symbol}) al precio actual de $${selectedAsset.priceUsd} USD. Indica entrada, stop-loss exacto, take-profit y tamaño por Kelly según mi capital.`,
                )
              }
              className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Bot className="w-4 h-4" />
              <span>Consultar Dictamen Agéntico</span>
            </button>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed max-w-4xl">
            {selectedAsset.rationale}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
            <div>
              <div className="text-xs text-slate-400">Media Móvil EMA(20)</div>
              <div className="mt-1 font-mono tabular-nums text-base font-medium text-slate-100">
                ${selectedAsset.ema20.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Stop-Loss Técnico</div>
              <div className="mt-1 font-mono tabular-nums text-base font-medium text-red-400">
                ${selectedAsset.stopLossUsd.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Take-Profit Objetivo</div>
              <div className="mt-1 font-mono tabular-nums text-base font-medium text-emerald-400">
                ${selectedAsset.takeProfitUsd.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Volatilidad ATR / VaR 95%</div>
              <div className="mt-1 font-mono tabular-nums text-base font-medium text-slate-100">
                {selectedAsset.atrPct}% · {selectedAsset.var95Pct}%
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
