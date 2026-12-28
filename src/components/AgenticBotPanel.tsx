import { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  Network,
  Send,
  ShieldX,
  X,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext.tsx';
import type { AgentMessage, AviatorAnalysis, RiskProfile, VerifiedSource } from '../types.ts';

interface AgenticBotPanelProps {
  open: boolean;
  onClose: () => void;
  capitalUsd: number;
  riskProfile: RiskProfile;
  dailyStopLossPct: number;
  currentDrawdownPct: number;
  aviatorAnalysis: AviatorAnalysis | null;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
}

const QUICK_PROMPTS = [
  '¿Qué criptoactivos cumplen viabilidad financiera para entrar hoy?',
  'Analiza los mejores mercados de BetPlay y WPlay con EV positivo',
  'Evalúa si las condiciones actuales de Aviator permiten apostar o esperar',
  'Audita la distribución óptima de mi capital y límites de Stop-Loss',
];

export default function AgenticBotPanel({
  open,
  onClose,
  capitalUsd,
  riskProfile,
  dailyStopLossPct,
  currentDrawdownPct,
  aviatorAnalysis,
  pendingPrompt,
  onClearPendingPrompt,
}: AgenticBotPanelProps) {
  const { memories, calibration, saveMemoryNode } = useFirebase();
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 'init-welcome',
      role: 'assistant',
      verdict: 'VIABLE',
      content:
        'Soy tu asistente financiero agéntico con verificación web en vivo y memoria de autoaprendizaje 3D. Analizo tus métricas de criptoactivos, cuotas de referencia de BetPlay y WPlay, y probabilidad matemática en Aviator. Solo aprobaré una recomendación cuando el valor esperado y la gestión de riesgo protejan tu capital.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const sendQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || loading) return;

    const userMessage: AgentMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setInput('');
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          context: {
            capitalUsd,
            riskProfile,
            dailyStopLossPct,
            currentDrawdownPct,
            aviatorAnalysis,
            adaptiveCautionFactor: calibration.adaptiveCautionFactor,
            recentMemories: memories.slice(0, 6).map((m) => ({
              titulo: m.title,
              categoria: m.category,
              veredicto: m.verdict,
              resultadoReal: m.outcome,
            })),
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo obtener respuesta del Bot Agéntico.');
      }

      const safeSources: VerifiedSource[] = Array.isArray(data.sources)
        ? data.sources.filter(
            (s: unknown): s is VerifiedSource =>
              Boolean(s) &&
              typeof (s as VerifiedSource).url === 'string' &&
              ((s as VerifiedSource).url.startsWith('https://') ||
                (s as VerifiedSource).url.startsWith('http://')),
          )
        : [];

      let memorySaved = false;
      if (data.suggestedMemory && typeof data.suggestedMemory === 'object') {
        try {
          await saveMemoryNode({
            title: String(data.suggestedMemory.title || trimmed.slice(0, 72)),
            summary: String(data.suggestedMemory.summary || data.content || ''),
            category: data.suggestedMemory.category || 'investigacion',
            verdict: data.suggestedMemory.verdict || data.verdict || 'PRECAUCION',
            confidence: Number(data.suggestedMemory.confidence) || 74,
            sourceLabel: String(data.suggestedMemory.sourceLabel || 'Bot Agéntico'),
            sourceUrls: safeSources.map((s) => s.url).slice(0, 6),
          });
          memorySaved = true;
        } catch {
          memorySaved = false;
        }
      }

      const botMessage: AgentMessage = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        verdict: data.verdict,
        content: data.content,
        sources: safeSources,
        memorySaved,
        timestamp: data.timestamp || new Date().toISOString(),
      };
      setMessages((prev) => [...prev, botMessage]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Error de conexión con el servidor agéntico.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && pendingPrompt) {
      sendQuery(pendingPrompt);
      onClearPendingPrompt();
    }
  }, [open, pendingPrompt]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/65"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        aria-label="Asistente Financiero Agéntico"
        className="relative z-10 w-full max-w-xl h-full bg-[#0E1522] border-l border-slate-800 flex flex-col"
      >
        <header className="flex items-center justify-between px-6 h-16 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <Bot className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Bot Financiero Agéntico
              </h2>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                Capital ${capitalUsd.toLocaleString('en-US')} · Stop-Loss {dailyStopLossPct}%
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar asistente"
            className="p-2 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[92%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-sky-500/15 border border-sky-500/30 text-slate-100'
                    : 'bg-[#131C2E] border border-slate-800 text-slate-200'
                }`}
              >
                {msg.role === 'assistant' && msg.verdict && (
                  <div className="flex items-center gap-2 pb-2 mb-2 border-b border-slate-800/80 text-xs font-medium">
                    {msg.verdict === 'VIABLE' && (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="text-emerald-400">
                          Dictamen: Operación Viable
                        </span>
                      </>
                    )}
                    {msg.verdict === 'PRECAUCION' && (
                      <>
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-amber-400">
                          Dictamen: Precaución / Esperar Confirmación
                        </span>
                      </>
                    )}
                    {msg.verdict === 'NO_VIABLE' && (
                      <>
                        <ShieldX className="w-4 h-4 text-red-400 shrink-0" />
                        <span className="text-red-400">
                          Dictamen: No Viable — Proteger Capital
                        </span>
                      </>
                    )}
                  </div>
                )}
                <div className="whitespace-pre-wrap space-y-2">
                  {msg.content.split('\n\n').map((block, i) => (
                    <p key={i}>
                      {block.split('**').map((part, idx) =>
                        idx % 2 === 1 ? (
                          <strong key={idx} className="font-semibold text-slate-50">
                            {part}
                          </strong>
                        ) : (
                          part
                        ),
                      )}
                    </p>
                  ))}
                </div>
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-400">
                      Fuentes verificadas en la web:
                    </div>
                    <div className="flex flex-col gap-1">
                      {msg.sources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[11px] text-sky-400 hover:text-sky-300 truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.title || src.url}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500">
                  <span>
                    {new Date(msg.timestamp).toLocaleTimeString('es-CO', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {msg.memorySaved && (
                    <span className="inline-flex items-center gap-1 text-emerald-400/90 font-sans">
                      <Network className="w-3 h-3" />
                      Guardado en Memoria 3D
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="bg-[#131C2E] border border-slate-800 rounded-lg px-4 py-3 text-sm text-slate-300">
              Verificando datos en la web, consultando memoria aprendida y evaluando riesgo...
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-950/40 border border-red-800/60 rounded-lg px-4 py-3 text-sm text-red-200">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-800 space-y-3 bg-[#0B111A]">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => sendQuery(q)}
                className="text-left text-xs px-2.5 py-1.5 rounded bg-slate-800/70 hover:bg-slate-800 text-slate-300 border border-slate-700/70 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuery(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Consulta sobre BTC, cuotas BetPlay/WPlay o estrategia Aviator..."
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#111827] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-medium text-sm transition-colors disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Enviar</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
