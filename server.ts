import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  analyzeAviatorHistory,
  generateProvablyFairCrash,
  getCryptoMarkets,
  getSportsEvents,
  runAviatorBacktest,
  runAviatorMonteCarlo,
  tickLiveOdds,
} from './src/server/quantEngine.ts';
import type { AviatorMode, RiskProfile } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY no está configurada en el entorno del servidor. Verifica el panel Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// --- CRYPTO ENDPOINTS ---
app.get('/api/crypto/markets', async (req, res) => {
  try {
    const capitalUsd = Math.max(100, Number(req.query.capital) || 10000);
    const riskProfile = (
      ['conservador', 'balanceado', 'dinamico'].includes(String(req.query.profile))
        ? String(req.query.profile)
        : 'balanceado'
    ) as RiskProfile;
    const caution = Math.max(0.5, Math.min(2.0, Number(req.query.caution) || 1.0));
    const data = await getCryptoMarkets(capitalUsd, riskProfile, caution);
    res.json(data);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al consultar mercados cripto.',
    });
  }
});

// --- SPORTS BETTING (BetPlay & WPlay) ENDPOINTS ---
app.get('/api/sports/events', (req, res) => {
  const capitalUsd = Math.max(100, Number(req.query.capital) || 10000);
  res.json(getSportsEvents(capitalUsd));
});

app.get('/api/sports/odds-stream', (req, res) => {
  const capitalUsd = Math.max(100, Number(req.query.capital) || 10000);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Send initial snapshot immediately
  res.write(`data: ${JSON.stringify({ type: 'snapshot', ...getSportsEvents(capitalUsd) })}\n\n`);

  const interval = setInterval(() => {
    const update = tickLiveOdds(capitalUsd);
    res.write(
      `data: ${JSON.stringify({
        type: 'tick',
        events: update.events,
        newAlert: update.newAlert,
      })}\n\n`,
    );
  }, 6500);

  req.on('close', () => {
    clearInterval(interval);
    res.end();
  });
});

// --- AVIATOR PREDICTOR & SIMULATOR ENDPOINTS ---
app.post('/api/aviator/analyze', (req, res) => {
  const {
    multipliers = [],
    bankrollUsd = 1000,
    sessionDrawdownPct = 0,
    dailyStopLossPct = 5,
  } = req.body ?? {};
  const analysis = analyzeAviatorHistory(
    Array.isArray(multipliers) ? multipliers : [],
    Number(bankrollUsd) || 1000,
    Number(sessionDrawdownPct) || 0,
    Number(dailyStopLossPct) || 5,
  );
  res.json(analysis);
});

app.post('/api/aviator/simulate', (req, res) => {
  const {
    roundsCount = 1000,
    strategyMode = 'CONSERVADOR_1_35X',
    initialBankroll = 1000,
    stakePct = 1.0,
    targetCashout = 1.35,
    stopLossPct = 5.0,
  } = req.body ?? {};

  const result = runAviatorMonteCarlo(
    Number(roundsCount) || 1000,
    strategyMode as AviatorMode,
    Number(initialBankroll) || 1000,
    Number(stakePct) || 1.0,
    Number(targetCashout) || 1.35,
    Number(stopLossPct) || 5.0,
  );
  res.json(result);
});

app.get('/api/aviator/next-crash', (_req, res) => {
  res.json({
    multiplier: generateProvablyFairCrash(),
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/aviator/backtest', (req, res) => {
  const {
    multipliers = [],
    initialBankroll = 1000,
    dailyStopLossPct = 5.0,
    lookbackWindow = 10,
    strategyMode = 'AUTO',
  } = req.body ?? {};

  const parsed = Array.isArray(multipliers)
    ? multipliers
        .map((m) => Number(m))
        .filter((m) => Number.isFinite(m) && m >= 1.0 && m <= 1000)
    : [];

  if (parsed.length < 10) {
    res.status(400).json({
      error:
        'Debes cargar al menos 10 multiplicadores históricos válidos (>= 1.00x) para ejecutar el backtesting.',
    });
    return;
  }

  const safeWindow = Math.max(8, Math.min(25, Math.min(parsed.length - 2, Number(lookbackWindow) || 10)));
  const result = runAviatorBacktest(
    parsed,
    Number(initialBankroll) || 1000,
    Number(dailyStopLossPct) || 5.0,
    safeWindow,
    strategyMode as 'AUTO' | AviatorMode,
  );
  res.json(result);
});

function sanitizeUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function extractCitationsFromInteraction(interaction: unknown): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const out: Array<{ url: string; title?: string }> = [];
  const steps = (interaction as { steps?: Array<{ type?: string; content?: Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> }> }> })?.steps ?? [];
  for (const step of steps) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              const safeUrl = sanitizeUrl(ann.url);
              if (safeUrl && !seen.has(safeUrl)) {
                seen.add(safeUrl);
                out.push({ url: safeUrl, title: ann.title });
              }
            }
          }
        }
      }
    }
  }
  return out.slice(0, 6);
}

// --- AGENTIC FINANCIAL ASSISTANT (GEMINI + GOOGLE SEARCH GROUNDING + SELF-LEARNING MEMORY) ---
app.post('/api/agent/chat', async (req, res) => {
  try {
    const { message, history = [], context } = req.body ?? {};
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      res.status(400).json({ error: 'Debes proporcionar una consulta para el asistente financiero.' });
      return;
    }

    const ai = getGeminiClient();
    const capitalUsd = Number(context?.capitalUsd) || 10000;
    const riskProfile = (context?.riskProfile as RiskProfile) || 'balanceado';
    const cautionFactor = Math.max(0.5, Math.min(2.0, Number(context?.adaptiveCautionFactor) || 1.0));
    const cryptoSnapshot = await getCryptoMarkets(capitalUsd, riskProfile, cautionFactor);
    const sportsSnapshot = getSportsEvents(capitalUsd);

    const recentMemories = Array.isArray(context?.recentMemories)
      ? context.recentMemories.slice(0, 8)
      : [];

    const liveContextPayload = {
      perfilUsuario: {
        capitalTotalUsd: capitalUsd,
        perfilRiesgo: riskProfile,
        stopLossDiarioPct: context?.dailyStopLossPct ?? 5,
        drawdownActualPct: context?.currentDrawdownPct ?? 0,
        factorCautelaAprendido: cautionFactor,
      },
      fuenteCripto: cryptoSnapshot.feedProvider,
      criptoactivos: cryptoSnapshot.assets.map((a) => ({
        symbol: a.symbol,
        precio: a.priceUsd,
        cambio24h: a.change24hPct,
        rsi14: a.rsi14,
        ema20: a.ema20,
        sharpe: a.sharpeRatio,
        var95Pct: a.var95Pct,
        kellyPct: a.kellyFractionPct,
        asignacionUsd: a.suggestedUsd,
        stopLoss: a.stopLossUsd,
        takeProfit: a.takeProfitUsd,
        riesgoBeneficio: a.riskRewardRatio,
        viabilidad: a.viabilityScore,
        veredictoModelo: a.verdict,
      })),
      eventosDeportivosReferencia: sportsSnapshot.events.map((e) => ({
        partido: `${e.homeTeam} vs ${e.awayTeam}`,
        liga: e.league,
        mercado: e.marketName,
        seleccion: e.selection,
        cuotaBetPlay: e.betplayOdds,
        cuotaWPlay: e.wplayOdds,
        probModeloPct: e.modelProbPct,
        evPct: e.expectedValuePct,
        kellyStakePct: e.kellyStakePct,
        veredictoModelo: e.verdict,
      })),
      estadoAviator: context?.aviatorAnalysis ?? null,
      memoriaAprendizajePrevia: recentMemories,
    };

    const conversationHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map((m: { role: string; content: string }) => `${m.role === 'user' ? 'Usuario' : 'Bot'}: ${m.content}`)
          .join('\n')
      : '';

    const fullPrompt = `Eres "Criterio Quant", un Bot Agéntico financiero con verificación web en vivo (Google Search) y memoria de autoaprendizaje constante.

REGLAS ESTRICTAS:
1. USA Google Search para verificar noticias recientes, precios, lesiones o contexto real cuando la consulta involucre mercados cripto, partidos o eventos actuales.
2. NUNCA recomiendes invertir o apostar si los números no son matemáticamente viables o si comprometen el capital inicial (R/B < 1:2 en cripto, EV < +3% en deportes, o alta varianza en Aviator).
3. Ten en cuenta la "memoriaAprendizajePrevia" y el "factorCautelaAprendido" (${cautionFactor}) para ajustar tu prudencia con base en aciertos y errores pasados.
4. Responde SIEMPRE en español claro y empieza EXACTAMENTE con estas tres líneas de encabezado:
[VEREDICTO: VIABLE|PRECAUCION|NO_VIABLE]
[CATEGORIA: cripto|deportes|aviator|investigacion|riesgo]
[TITULO: resumen breve de max 80 caracteres]

Después de esas tres líneas, escribe:
- Resumen ejecutivo en 1 párrafo.
- Datos y estadísticas verificadas (citando valores reales del contexto o búsqueda web).
- Plan exacto de gestión de riesgo (Kelly Fraccional, Stop-Loss y protección de capital).

CONTEXTO CUANTITATIVO EN TIEMPO REAL:
${JSON.stringify(liveContextPayload, null, 2)}

HISTORIAL RECIENTE:
${conversationHistory || 'Inicio de sesión.'}

CONSULTA DEL USUARIO:
${message.slice(0, 1200)}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: fullPrompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const rawText = (interaction.output_text ?? '').trim();
    const sources = extractCitationsFromInteraction(interaction);

    const verdictMatch = rawText.match(/\[VEREDICTO:\s*(VIABLE|PRECAUCION|NO_VIABLE)\]/i);
    const catMatch = rawText.match(/\[CATEGORIA:\s*(cripto|deportes|aviator|investigacion|riesgo)\]/i);
    const titleMatch = rawText.match(/\[TITULO:\s*([^\]]+)\]/i);

    const verdict = (verdictMatch?.[1]?.toUpperCase() ?? 'PRECAUCION') as
      | 'VIABLE'
      | 'PRECAUCION'
      | 'NO_VIABLE';
    const category = (catMatch?.[1]?.toLowerCase() ?? 'investigacion') as
      | 'cripto'
      | 'deportes'
      | 'aviator'
      | 'investigacion'
      | 'riesgo';
    const title = (titleMatch?.[1] ?? message.slice(0, 72)).trim().slice(0, 120);

    const cleanContent = rawText
      .replace(/\[VEREDICTO:[^\]]+\]\s*/gi, '')
      .replace(/\[CATEGORIA:[^\]]+\]\s*/gi, '')
      .replace(/\[TITULO:[^\]]+\]\s*/gi, '')
      .trim();

    res.json({
      verdict,
      content: cleanContent,
      sources,
      suggestedMemory: {
        title,
        summary: cleanContent.slice(0, 1300),
        category,
        verdict,
        confidence: sources.length > 0 ? 84 : verdict === 'VIABLE' ? 76 : 64,
        sourceLabel: sources.length > 0 ? 'Google Search + Datos en vivo' : cryptoSnapshot.feedProvider ?? 'Análisis cuantitativo',
        sourceUrls: sources.map((s) => s.url).slice(0, 6),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error en /api/agent/chat:', err);
    const msg = err instanceof Error ? err.message : 'Error al consultar el Bot Agéntico.';
    res.status(500).json({ error: msg });
  }
});

// --- VERIFIED WEB RESEARCH & MEMORY GENERATION ENDPOINT ---
app.post('/api/agent/research', async (req, res) => {
  try {
    const { topic, category = 'investigacion' } = req.body ?? {};
    if (!topic || typeof topic !== 'string' || topic.trim().length < 3) {
      res.status(400).json({ error: 'Indica un tema de investigación válido (mínimo 3 caracteres).' });
      return;
    }

    const safeCategory = ['cripto', 'deportes', 'aviator', 'investigacion', 'riesgo'].includes(String(category))
      ? String(category)
      : 'investigacion';

    const ai = getGeminiClient();
    const prompt = `Investiga con datos reales y verificados actuales sobre: "${topic.trim().slice(0, 300)}".
Entrega una síntesis objetiva, verificada y útil para un inversionista/analista en español (máximo 180 palabras).
Incluye métricas o hechos concretos comprobables, riesgos principales y una conclusión clara.
No uses relleno ni especulaciones.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const summary = (interaction.output_text ?? '').trim().slice(0, 1400);
    const sources = extractCitationsFromInteraction(interaction);

    res.json({
      title: topic.trim().slice(0, 120),
      summary: summary || 'Investigación completada sin datos concluyentes.',
      category: safeCategory,
      verdict: 'VERIFICADO',
      confidence: sources.length >= 2 ? 90 : sources.length === 1 ? 78 : 62,
      sourceLabel: sources.length > 0 ? `Verificado en web (${sources.length} fuentes)` : 'Síntesis cuantitativa',
      sources,
      sourceUrls: sources.map((s) => s.url).slice(0, 6),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error en /api/agent/research:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al ejecutar investigación verificada.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Criterio Quant escuchando en http://0.0.0.0:${PORT}`);
  });
}

startServer();
