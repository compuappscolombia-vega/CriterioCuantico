import {
  Activity,
  BarChart3,
  Coins,
  Network,
  Plane,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import type { RiskProfile, WorkspaceTab } from '../types.ts';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  capitalUsd: number;
  onChangeCapital: (value: number) => void;
  riskProfile: RiskProfile;
  onChangeRiskProfile: (profile: RiskProfile) => void;
  dailyStopLossPct: number;
  onChangeStopLoss: (value: number) => void;
  unreadAlertsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  cautionFactor?: number;
  userLabel?: string | null;
}

const NAV_ITEMS: {
  id: WorkspaceTab;
  label: string;
  subtitle: string;
  icon: typeof ShieldAlert;
}[] = [
  {
    id: 'riesgo',
    label: 'Control de Riesgo',
    subtitle: 'Capital, VaR y alertas',
    icon: ShieldAlert,
  },
  {
    id: 'cripto',
    label: 'Criptoactivos',
    subtitle: 'Estrategia, RSI y Kelly',
    icon: Coins,
  },
  {
    id: 'deportes',
    label: 'BetPlay y WPlay',
    subtitle: 'Cuotas, xG y alertas',
    icon: TrendingUp,
  },
  {
    id: 'aviator',
    label: 'Predictor Aviator',
    subtitle: 'Simulación y probabilidad',
    icon: Plane,
  },
  {
    id: 'memoria',
    label: 'Memoria 3D',
    subtitle: 'Universo y autoaprendizaje',
    icon: Network,
  },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  capitalUsd,
  onChangeCapital,
  riskProfile,
  onChangeRiskProfile,
  dailyStopLossPct,
  onChangeStopLoss,
  unreadAlertsCount,
  mobileOpen,
  onCloseMobile,
  cautionFactor = 1.0,
  userLabel,
}: SidebarProps) {
  const sidebarBody = (
    <div className="flex h-full flex-col justify-between bg-[#0E1522] border-r border-slate-800/90 w-[264px] shrink-0">
      <div>
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800/90">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-sky-400 shrink-0" />
            <span className="font-display text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap">
              Criterio Quant
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Cerrar menú"
            className="lg:hidden p-1.5 text-slate-400 hover:text-slate-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="px-3 py-5 space-y-1" aria-label="Módulos principales">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left transition-colors ${
                  active
                    ? 'bg-slate-800/80 text-slate-50 border border-slate-700/80'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-sky-400' : 'text-slate-500'}`}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium whitespace-nowrap truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 whitespace-nowrap truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </div>
                {item.id === 'deportes' && unreadAlertsCount > 0 && (
                  <span className="font-mono tabular-nums text-xs text-amber-400 font-medium pl-2 shrink-0">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Capital & Risk Parameters */}
      <div className="p-4 border-t border-slate-800/90 space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-medium text-slate-300">Parámetros de Capital</span>
          <Activity className="w-3.5 h-3.5 text-slate-500" />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="sidebar-capital"
            className="block text-xs text-slate-400"
          >
            Capital Base (USD)
          </label>
          <input
            id="sidebar-capital"
            type="number"
            min={100}
            step={500}
            value={capitalUsd}
            onChange={(e) => onChangeCapital(Math.max(100, Number(e.target.value) || 100))}
            className="w-full px-3 py-2 rounded-md bg-[#0B111A] border border-slate-800 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs text-slate-400">Perfil de Riesgo</span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#0B111A] border border-slate-800">
            {(
              [
                { id: 'conservador', label: 'Bajo' },
                { id: 'balanceado', label: 'Medio' },
                { id: 'dinamico', label: 'Alto' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeRiskProfile(opt.id)}
                className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  riskProfile === opt.id
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="sidebar-stoploss" className="text-slate-400">
              Stop-Loss Diario
            </label>
            <span className="font-mono tabular-nums text-slate-200">
              {dailyStopLossPct.toFixed(1)}%
            </span>
          </div>
          <input
            id="sidebar-stoploss"
            type="range"
            min={2}
            max={12}
            step={0.5}
            value={dailyStopLossPct}
            onChange={(e) => onChangeStopLoss(Number(e.target.value))}
            className="w-full accent-sky-500 cursor-pointer"
          />
        </div>

        <div className="pt-2 border-t border-slate-800/70 space-y-1 text-[11px]">
          <div className="flex items-center justify-between text-slate-400">
            <span>Cautela aprendida</span>
            <span className="font-mono tabular-nums text-sky-300">
              {cautionFactor.toFixed(2)}x
            </span>
          </div>
          {userLabel && (
            <div className="text-slate-500 truncate" title={userLabel}>
              Sincronizado: {userLabel}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-screen sticky top-0">{sidebarBody}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
