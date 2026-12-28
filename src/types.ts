export type RiskProfile = 'conservador' | 'balanceado' | 'dinamico';

export type WorkspaceTab = 'riesgo' | 'cripto' | 'deportes' | 'aviator' | 'memoria';

export type CryptoVerdict = 'VIABLE' | 'ESPERAR' | 'RIESGO_ALTO';

export interface CryptoAsset {
  symbol: string;
  name: string;
  priceUsd: number;
  change24hPct: number;
  volume24hUsd: number;
  high24h: number;
  low24h: number;
  rsi14: number;
  ema20: number;
  ema50: number;
  atrPct: number;
  sharpeRatio: number;
  var95Pct: number;
  kellyFractionPct: number;
  suggestedUsd: number;
  stopLossUsd: number;
  takeProfitUsd: number;
  riskRewardRatio: number;
  viabilityScore: number;
  verdict: CryptoVerdict;
  strategyName: string;
  rationale: string;
  sparkline: number[];
  source: 'live' | 'referencia';
}

export interface CryptoMarketResponse {
  updatedAt: string;
  feedSource: 'live' | 'referencia';
  feedProvider?: string;
  capitalUsd: number;
  riskProfile: RiskProfile;
  portfolioVar95Usd: number;
  portfolioSharpe: number;
  totalAllocatedUsd: number;
  reserveUsd: number;
  assets: CryptoAsset[];
}

export interface PlayerFactor {
  name: string;
  team: string;
  role: string;
  status: 'Titular Confirmado' | 'Duda Médica' | 'Baja Confirmada';
  impactNote: string;
}

export interface OddsPoint {
  time: string;
  betplay: number;
  wplay: number;
}

export interface SportsEvent {
  id: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  kickoffLabel: string;
  venue: string;
  marketName: string;
  selection: string;
  betplayOdds: number;
  wplayOdds: number;
  bestBookmaker: 'BetPlay' | 'WPlay';
  bestOdds: number;
  impliedProbPct: number;
  modelProbPct: number;
  expectedValuePct: number;
  edgePct: number;
  kellyStakePct: number;
  recommendedStakeUsd: number;
  maxLossLimitUsd: number;
  confidence: 'ALTA' | 'MEDIA' | 'BAJA';
  verdict: 'APOSTAR_VIABLE' | 'MONITOREAR' | 'NO_APOSTAR';
  stats: {
    homeXg: number;
    awayXg: number;
    homeForm: string;
    awayForm: string;
    h2hSummary: string;
    restDaysHome: number;
    restDaysAway: number;
    conditionNote: string;
  };
  keyPlayers: PlayerFactor[];
  oddsHistory: OddsPoint[];
  technicalSummary: string;
}

export interface OddsAlert {
  id: string;
  eventId: string;
  matchLabel: string;
  bookmaker: 'BetPlay' | 'WPlay';
  market: string;
  oldOdds: number;
  newOdds: number;
  deltaPct: number;
  evPct: number;
  severity: 'CRITICA' | 'ALTA' | 'INFORMATIVA';
  message: string;
  timestamp: string;
}

export interface AviatorRound {
  id: string;
  multiplier: number;
  timestamp: string;
  source: 'simulacion' | 'manual';
}

export type AviatorMode =
  | 'CONSERVADOR_1_35X'
  | 'BALANCEADO_DOBLE'
  | 'ABSTENCION_OBLIGATORIA';

export interface AviatorAnalysis {
  totalRounds: number;
  earlyCrashRatePct: number;
  midRangeRatePct: number;
  highPeakRatePct: number;
  empiricalMean: number;
  theoreticalUnder150Pct: number;
  zScoreDeviation: number;
  volatilityRegime: 'COMPRESION' | 'NORMAL' | 'ALTA_VARIANZA';
  recommendedMode: AviatorMode;
  entrySignal: 'APOSTAR' | 'ESPERAR' | 'DETENER';
  targetCashout: number;
  secondaryCashout: number | null;
  recommendedStakePct: number;
  recommendedStakeUsd: number;
  estimatedWinProbPct: number;
  mathematicalNote: string;
  safetyChecklist: {
    label: string;
    passed: boolean;
    detail: string;
  }[];
}

export interface AviatorSimulationResult {
  roundsCount: number;
  strategyMode: AviatorMode;
  targetCashout: number;
  initialBankroll: number;
  finalBankroll: number;
  netProfitUsd: number;
  roiPct: number;
  winRatePct: number;
  maxDrawdownPct: number;
  ruinProbabilityPct: number;
  precisionIndexPct: number;
  equityCurve: { round: number; balance: number }[];
}

export type AviatorBacktestOutcome =
  | 'ACIERTO'
  | 'FALLO'
  | 'OMITIDA_SALVADA'
  | 'OMITIDA_OPORTUNIDAD';

export interface AviatorBacktestRoundLog {
  roundIndex: number;
  actualMultiplier: number;
  signal: 'APOSTAR' | 'ESPERAR' | 'DETENER';
  mode: AviatorMode;
  targetCashout: number;
  stakeUsd: number;
  pnlUsd: number;
  balanceAfter: number;
  outcome: AviatorBacktestOutcome;
}

export interface AviatorBacktestResult {
  totalInputRounds: number;
  lookbackWindow: number;
  evaluatedRounds: number;
  signalsBetCount: number;
  signalsSkippedCount: number;
  winsCount: number;
  lossesCount: number;
  winRatePct: number;
  avoidedCrashesCount: number;
  avoidedLossEstimateUsd: number;
  initialBankroll: number;
  finalBankroll: number;
  netProfitUsd: number;
  roiPct: number;
  maxDrawdownPct: number;
  stopLossTriggered: boolean;
  blindFinalBankroll: number;
  blindRoiPct: number;
  alphaVsBlindPct: number;
  equityCurve: {
    round: number;
    strategyBalance: number;
    blindBalance: number;
  }[];
  roundsLog: AviatorBacktestRoundLog[];
}

export interface VerifiedSource {
  url: string;
  title?: string;
}

export type MemoryCategory = 'cripto' | 'deportes' | 'aviator' | 'investigacion' | 'riesgo';
export type MemoryVerdict = 'VIABLE' | 'PRECAUCION' | 'NO_VIABLE' | 'VERIFICADO';
export type MemoryOutcome = 'pendiente' | 'acierto' | 'fallo';

export interface MemoryNode {
  id: string;
  ownerId: string;
  title: string;
  summary: string;
  category: MemoryCategory;
  verdict: MemoryVerdict;
  confidence: number;
  outcome: MemoryOutcome;
  sourceLabel: string;
  sourceUrls: string[];
  relatedIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LearningCalibration {
  ownerId: string;
  cryptoWins: number;
  cryptoTotal: number;
  sportsWins: number;
  sportsTotal: number;
  aviatorWins: number;
  aviatorTotal: number;
  totalAnalyses: number;
  verifiedResearchCount: number;
  adaptiveCautionFactor: number;
  updatedAt: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  verdict?: 'VIABLE' | 'PRECAUCION' | 'NO_VIABLE';
  sources?: VerifiedSource[];
  memorySaved?: boolean;
  timestamp: string;
}

export interface RiskControlState {
  totalCapitalUsd: number;
  dailyStopLossPct: number;
  currentDrawdownPct: number;
  cryptoExposurePct: number;
  sportsExposurePct: number;
  aviatorExposurePct: number;
  emergencyLockActive: boolean;
}
