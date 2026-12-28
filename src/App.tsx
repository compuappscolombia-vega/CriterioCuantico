import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, LogIn, LogOut, Menu, User, X } from 'lucide-react';
import AgenticBotPanel from './components/AgenticBotPanel.tsx';
import AuthModal from './components/AuthModal.tsx';
import AviatorView from './components/AviatorView.tsx';
import CryptoView from './components/CryptoView.tsx';
import RiskDashboardView from './components/RiskDashboardView.tsx';
import Sidebar from './components/Sidebar.tsx';
import SportsView from './components/SportsView.tsx';
import UniverseMemoryView from './components/UniverseMemoryView.tsx';
import { useFirebase } from './context/FirebaseContext.tsx';
import type {
  AviatorAnalysis,
  AviatorRound,
  CryptoMarketResponse,
  OddsAlert,
  RiskProfile,
  SportsEvent,
  WorkspaceTab,
} from './types.ts';

const INITIAL_AVIATOR_ROUNDS: AviatorRound[] = [
  { id: 'r1', multiplier: 1.48, timestamp: '2026-12-01T07:10:00Z', source: 'simulacion' },
  { id: 'r2', multiplier: 2.34, timestamp: '2026-12-01T07:11:00Z', source: 'simulacion' },
  { id: 'r3', multiplier: 1.12, timestamp: '2026-12-01T07:12:00Z', source: 'simulacion' },
  { id: 'r4', multiplier: 3.85, timestamp: '2026-12-01T07:13:00Z', source: 'simulacion' },
  { id: 'r5', multiplier: 1.67, timestamp: '2026-12-01T07:14:00Z', source: 'simulacion' },
  { id: 'r6', multiplier: 1.92, timestamp: '2026-12-01T07:15:00Z', source: 'simulacion' },
  { id: 'r7', multiplier: 5.41, timestamp: '2026-12-01T07:16:00Z', source: 'simulacion' },
  { id: 'r8', multiplier: 1.54, timestamp: '2026-12-01T07:17:00Z', source: 'simulacion' },
  { id: 'r9', multiplier: 2.08, timestamp: '2026-12-01T07:18:00Z', source: 'simulacion' },
  { id: 'r10', multiplier: 1.76, timestamp: '2026-12-01T07:19:00Z', source: 'simulacion' },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  riesgo: 'Control de Riesgo',
  cripto: 'Criptoactivos',
  deportes: 'BetPlay y WPlay',
  aviator: 'Predictor Aviator',
  memoria: 'Memoria 3D',
};

export default function App() {
  const { user, preferences, calibration, savePreferences, logout } = useFirebase();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('riesgo');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [capitalUsd, setCapitalUsd] = useState(10000);
  const [riskProfile, setRiskProfile] = useState<RiskProfile>('balanceado');
  const [dailyStopLossPct, setDailyStopLossPct] = useState(5.0);
  const [currentDrawdownPct, setCurrentDrawdownPct] = useState(1.0);
  const hydratedPrefsForUid = useRef<string | null>(null);

  const [cryptoData, setCryptoData] = useState<CryptoMarketResponse | null>(null);
  const [cryptoLoading, setCryptoLoading] = useState(false);

  const [sportsEvents, setSportsEvents] = useState<SportsEvent[]>([]);
  const [oddsAlerts, setOddsAlerts] = useState<OddsAlert[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [toastAlert, setToastAlert] = useState<OddsAlert | null>(null);

  const [aviatorRounds, setAviatorRounds] = useState<AviatorRound[]>(INITIAL_AVIATOR_ROUNDS);
  const [aviatorAnalysis, setAviatorAnalysis] = useState<AviatorAnalysis | null>(null);

  const [agentOpen, setAgentOpen] = useState(false);
  const [pendingAgentPrompt, setPendingAgentPrompt] = useState<string | null>(null);

  // Hydrate capital / risk preferences once when a signed-in user's profile arrives
  useEffect(() => {
    if (!user) {
      hydratedPrefsForUid.current = null;
      return;
    }
    if (preferences && hydratedPrefsForUid.current !== user.uid) {
      hydratedPrefsForUid.current = user.uid;
      setCapitalUsd(preferences.capitalUsd);
      setRiskProfile(preferences.riskProfile);
      setDailyStopLossPct(preferences.dailyStopLossPct);
    }
  }, [user, preferences]);

  // Persist user preference changes back to Firestore (debounced)
  useEffect(() => {
    if (!user || hydratedPrefsForUid.current !== user.uid) return;
    const timer = window.setTimeout(() => {
      void savePreferences({ capitalUsd, riskProfile, dailyStopLossPct });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [user, capitalUsd, riskProfile, dailyStopLossPct, savePreferences]);

  const fetchCrypto = useCallback(async () => {
    setCryptoLoading(true);
    try {
      const res = await fetch(
        `/api/crypto/markets?capital=${capitalUsd}&profile=${riskProfile}&caution=${calibration.adaptiveCautionFactor}`,
      );
      if (res.ok) {
        const json = (await res.json()) as CryptoMarketResponse;
        setCryptoData(json);
      }
    } finally {
      setCryptoLoading(false);
    }
  }, [capitalUsd, riskProfile, calibration.adaptiveCautionFactor]);

  useEffect(() => {
    fetchCrypto();
  }, [fetchCrypto]);

  // Real-time SSE odds monitor for BetPlay & WPlay
  useEffect(() => {
    const source = new EventSource(`/api/sports/odds-stream?capital=${capitalUsd}`);

    source.onopen = () => {
      setSseConnected(true);
    };

    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          type: 'snapshot' | 'tick';
          events: SportsEvent[];
          alerts?: OddsAlert[];
          newAlert?: OddsAlert | null;
        };
        if (payload.events) {
          setSportsEvents(payload.events);
        }
        if (payload.type === 'snapshot' && payload.alerts) {
          setOddsAlerts(payload.alerts);
        } else if (payload.type === 'tick' && payload.newAlert) {
          const alert = payload.newAlert;
          setOddsAlerts((prev) => [alert, ...prev].slice(0, 20));
          if (alert.severity === 'CRITICA' || alert.severity === 'ALTA') {
            setToastAlert(alert);
          }
        }
      } catch {
        // Ignore malformed SSE frames
      }
    };

    source.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      source.close();
      setSseConnected(false);
    };
  }, [capitalUsd]);

  // Re-evaluate Aviator probability model whenever rounds, capital, or drawdown change
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/aviator/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        multipliers: aviatorRounds.map((r) => r.multiplier),
        bankrollUsd: Number((capitalUsd * 0.15).toFixed(2)),
        sessionDrawdownPct: currentDrawdownPct,
        dailyStopLossPct,
      }),
    })
      .then((r) => r.json())
      .then((json: AviatorAnalysis) => setAviatorAnalysis(json))
      .catch(() => {
        // Ignore aborted fetches
      });

    return () => controller.abort();
  }, [aviatorRounds, capitalUsd, currentDrawdownPct, dailyStopLossPct]);

  const handleAskAgent = (prompt: string) => {
    setPendingAgentPrompt(prompt);
    setAgentOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#0B111A] text-slate-100 flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        capitalUsd={capitalUsd}
        onChangeCapital={setCapitalUsd}
        riskProfile={riskProfile}
        onChangeRiskProfile={setRiskProfile}
        dailyStopLossPct={dailyStopLossPct}
        onChangeStopLoss={setDailyStopLossPct}
        unreadAlertsCount={oddsAlerts.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        cautionFactor={calibration.adaptiveCautionFactor}
        userLabel={user ? (preferences?.displayName || user.displayName || user.email) : null}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean 3-Zone Top Bar */}
        <header className="h-16 px-4 sm:px-8 border-b border-slate-800/90 bg-[#0B111A]/95 sticky top-0 z-30 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegación"
              className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-slate-100 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-sm font-semibold text-slate-100 whitespace-nowrap truncate">
              {TAB_TITLES[activeTab]}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
            <span>Capital ${capitalUsd.toLocaleString('en-US')}</span>
            <span aria-hidden="true">·</span>
            <span>Drawdown {currentDrawdownPct.toFixed(1)}%</span>
            <span aria-hidden="true">·</span>
            <span>Stop-Loss {dailyStopLossPct.toFixed(1)}%</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-300 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-800 whitespace-nowrap max-w-[160px] truncate">
                  <User className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate">
                    {preferences?.displayName || user.displayName || user.email?.split('@')[0]}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Cerrar sesión"
                  title="Cerrar sesión"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 transition-colors shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-400" />
                <span>Acceder / Registro</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAgentOpen(true)}
              className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Bot className="w-4 h-4" />
              <span className="hidden sm:inline">Consultar Bot Agéntico</span>
              <span className="sm:hidden">Bot</span>
            </button>
          </div>
        </header>

        {/* Live Pre-Match Odds Alert Toast */}
        {toastAlert && (
          <div className="mx-4 sm:mx-8 mt-4 px-4 py-3 rounded-lg bg-[#131C2E] border border-amber-500/40 flex items-center justify-between gap-4 text-xs">
            <div className="min-w-0">
              <span className="font-semibold text-amber-400">
                Alerta de Cuota ({toastAlert.bookmaker})
              </span>
              <span className="mx-2 text-slate-600">·</span>
              <span className="text-slate-200">{toastAlert.message}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('deportes');
                  setToastAlert(null);
                }}
                className="text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap"
              >
                Ver mercado
              </button>
              <button
                type="button"
                onClick={() => setToastAlert(null)}
                aria-label="Descartar alerta"
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'riesgo' && (
            <RiskDashboardView
              capitalUsd={capitalUsd}
              dailyStopLossPct={dailyStopLossPct}
              currentDrawdownPct={currentDrawdownPct}
              onChangeDrawdown={setCurrentDrawdownPct}
              cryptoData={cryptoData}
              sportsEvents={sportsEvents}
              oddsAlerts={oddsAlerts}
              aviatorAnalysis={aviatorAnalysis}
              onNavigateTab={setActiveTab}
              onAskAgent={handleAskAgent}
              cautionFactor={calibration.adaptiveCautionFactor}
            />
          )}

          {activeTab === 'cripto' && (
            <CryptoView
              data={cryptoData}
              loading={cryptoLoading}
              onRefresh={fetchCrypto}
              onAskAgent={handleAskAgent}
            />
          )}

          {activeTab === 'deportes' && (
            <SportsView
              events={sportsEvents}
              alerts={oddsAlerts}
              sseConnected={sseConnected}
              onAskAgent={handleAskAgent}
            />
          )}

          {activeTab === 'aviator' && (
            <AviatorView
              capitalUsd={capitalUsd}
              dailyStopLossPct={dailyStopLossPct}
              currentDrawdownPct={currentDrawdownPct}
              analysis={aviatorAnalysis}
              rounds={aviatorRounds}
              onUpdateRounds={setAviatorRounds}
              onAskAgent={handleAskAgent}
            />
          )}

          {activeTab === 'memoria' && (
            <UniverseMemoryView onOpenAuth={() => setAuthModalOpen(true)} />
          )}
        </main>
      </div>

      <AgenticBotPanel
        open={agentOpen}
        onClose={() => setAgentOpen(false)}
        capitalUsd={capitalUsd}
        riskProfile={riskProfile}
        dailyStopLossPct={dailyStopLossPct}
        currentDrawdownPct={currentDrawdownPct}
        aviatorAnalysis={aviatorAnalysis}
        pendingPrompt={pendingAgentPrompt}
        onClearPendingPrompt={() => setPendingAgentPrompt(null)}
      />

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
