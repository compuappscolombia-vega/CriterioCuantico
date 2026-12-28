import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  clampText,
  db,
  handleFirestoreError,
  sanitizeId,
  sanitizeUrlList,
} from '../lib/firebase.ts';
import type {
  LearningCalibration,
  MemoryCategory,
  MemoryNode,
  MemoryOutcome,
  MemoryVerdict,
  RiskProfile,
} from '../types.ts';

export interface SaveMemoryInput {
  title: string;
  summary: string;
  category: MemoryCategory;
  verdict: MemoryVerdict;
  confidence: number;
  sourceLabel: string;
  sourceUrls?: string[];
  relatedIds?: string[];
}

interface UserPreferences {
  displayName: string;
  riskProfile: RiskProfile;
  capitalUsd: number;
  dailyStopLossPct: number;
}

const DEFAULT_CALIBRATION = (ownerId: string): LearningCalibration => ({
  ownerId,
  cryptoWins: 0,
  cryptoTotal: 0,
  sportsWins: 0,
  sportsTotal: 0,
  aviatorWins: 0,
  aviatorTotal: 0,
  totalAnalyses: 0,
  verifiedResearchCount: 0,
  adaptiveCautionFactor: 1.0,
  updatedAt: new Date().toISOString(),
});

// Starter conceptual knowledge nodes visible before login (clearly labeled as baseline)
export const BASELINE_PREVIEW_MEMORIES: MemoryNode[] = [
  {
    id: 'base-kelly-risk',
    ownerId: 'preview',
    title: 'Criterio de Kelly Fraccional (0.25x)',
    summary:
      'Dimensionamiento matemático de posición que protege contra la ruina en rachas adversas. Limita el riesgo por operación entre 0.5% y 3.0% del capital.',
    category: 'riesgo',
    verdict: 'VERIFICADO',
    confidence: 96,
    outcome: 'pendiente',
    sourceLabel: 'Fundamento cuantitativo',
    sourceUrls: [],
    relatedIds: ['base-crypto-ema', 'base-sports-ev', 'base-aviator-pareto'],
    createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 4).toISOString(),
  },
  {
    id: 'base-crypto-ema',
    ownerId: 'preview',
    title: 'Filtro Tendencial EMA(20) + RSI(14)',
    summary:
      'Prioriza activos cripto operando sobre la media exponencial de 20 períodos con RSI entre 38 y 69 y relación Riesgo/Beneficio mínima de 1:2.',
    category: 'cripto',
    verdict: 'VERIFICADO',
    confidence: 88,
    outcome: 'pendiente',
    sourceLabel: 'Protocolo técnico spot',
    sourceUrls: [],
    relatedIds: ['base-kelly-risk', 'base-var95'],
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: 'base-var95',
    ownerId: 'preview',
    title: 'Control de Pérdida Diaria (VaR 95%)',
    summary:
      'Estima la caída máxima esperada en un día normal con 95% de confianza estadística usando volatilidad logarítmica histórica.',
    category: 'riesgo',
    verdict: 'VERIFICADO',
    confidence: 93,
    outcome: 'pendiente',
    sourceLabel: 'Gestión de portafolio',
    sourceUrls: [],
    relatedIds: ['base-kelly-risk', 'base-crypto-ema'],
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'base-sports-ev',
    ownerId: 'preview',
    title: 'Valor Esperado Positivo (EV+) en Cuotas',
    summary:
      'Solo aprueba selecciones cuando la probabilidad real estimada supera a la probabilidad implícita de BetPlay/WPlay dejando al menos +3% de EV.',
    category: 'deportes',
    verdict: 'VERIFICADO',
    confidence: 91,
    outcome: 'pendiente',
    sourceLabel: 'Regla de valor esperado',
    sourceUrls: [],
    relatedIds: ['base-kelly-risk'],
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'base-aviator-pareto',
    ownerId: 'preview',
    title: 'Distribución Pareto en Aviator (97% RTP)',
    summary:
      'Cada ronda es matemáticamente independiente con probabilidad teórica P(M ≥ x) = 0.97/x. La disciplina de stop-loss y tamaño fijo es clave para limitar pérdidas.',
    category: 'aviator',
    verdict: 'PRECAUCION',
    confidence: 98,
    outcome: 'pendiente',
    sourceLabel: 'Probabilidad verificada',
    sourceUrls: [],
    relatedIds: ['base-kelly-risk'],
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
  },
];

function timestampToIso(value: unknown): string {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  preferences: UserPreferences | null;
  memories: MemoryNode[];
  calibration: LearningCalibration;
  isPreviewMode: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  savePreferences: (prefs: Partial<UserPreferences>) => Promise<void>;
  saveMemoryNode: (input: SaveMemoryInput) => Promise<MemoryNode>;
  recordMemoryOutcome: (memoryId: string, outcome: MemoryOutcome) => Promise<void>;
  deleteMemoryNode: (memoryId: string) => Promise<void>;
  saveStarterNodesToCloud: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [memories, setMemories] = useState<MemoryNode[]>(BASELINE_PREVIEW_MEMORIES);
  const [calibration, setCalibration] = useState<LearningCalibration>(
    DEFAULT_CALIBRATION('preview'),
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setPreferences(null);
        setMemories(BASELINE_PREVIEW_MEMORIES);
        setCalibration(DEFAULT_CALIBRATION('preview'));
      }
    });
    return unsubscribe;
  }, []);

  // Ensure user profile, private PII, and learning calibration docs exist on sign-in
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;

    let cancelled = false;
    (async () => {
      const profilePath = `users/${uid}`;
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        if (cancelled) return;
        if (snap.exists()) {
          const d = snap.data();
          setPreferences({
            displayName: String(d.displayName || user.displayName || 'Usuario'),
            riskProfile: (['conservador', 'balanceado', 'dinamico'].includes(d.riskProfile)
              ? d.riskProfile
              : 'balanceado') as RiskProfile,
            capitalUsd: Number(d.capitalUsd) || 10000,
            dailyStopLossPct: Number(d.dailyStopLossPct) || 5,
          });
        } else {
          const displayName = clampText(user.displayName || user.email?.split('@')[0] || 'Inversionista', 100);
          await setDoc(doc(db, 'users', uid), {
            uid,
            displayName,
            riskProfile: 'balanceado',
            capitalUsd: 10000,
            dailyStopLossPct: 5,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (user.email) {
            await setDoc(doc(db, 'users', uid, 'private', 'info'), {
              uid,
              email: clampText(user.email, 200),
              updatedAt: serverTimestamp(),
            });
          }
          setPreferences({
            displayName,
            riskProfile: 'balanceado',
            capitalUsd: 10000,
            dailyStopLossPct: 5,
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, profilePath);
      }

      const calPath = `users/${uid}/learning_stats/summary`;
      try {
        const calSnap = await getDoc(doc(db, 'users', uid, 'learning_stats', 'summary'));
        if (cancelled) return;
        if (!calSnap.exists()) {
          await setDoc(doc(db, 'users', uid, 'learning_stats', 'summary'), {
            ownerId: uid,
            cryptoWins: 0,
            cryptoTotal: 0,
            sportsWins: 0,
            sportsTotal: 0,
            aviatorWins: 0,
            aviatorTotal: 0,
            totalAnalyses: 0,
            verifiedResearchCount: 0,
            adaptiveCautionFactor: 1.0,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, calPath);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time bounded listeners for memories and calibration once signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const memPath = `users/${uid}/memories`;

    const memQuery = query(
      collection(db, memPath),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60),
    );

    const unsubMemories = onSnapshot(
      memQuery,
      (snapshot) => {
        const items: MemoryNode[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId),
            title: String(d.title),
            summary: String(d.summary),
            category: d.category as MemoryCategory,
            verdict: d.verdict as MemoryVerdict,
            confidence: Number(d.confidence) || 70,
            outcome: (d.outcome || 'pendiente') as MemoryOutcome,
            sourceLabel: String(d.sourceLabel || 'Análisis'),
            sourceUrls: Array.isArray(d.sourceUrls) ? d.sourceUrls.map(String) : [],
            relatedIds: Array.isArray(d.relatedIds) ? d.relatedIds.map(String) : [],
            createdAt: timestampToIso(d.createdAt),
            updatedAt: timestampToIso(d.updatedAt),
          };
        });
        setMemories(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, memPath);
      },
    );

    const calPath = `users/${uid}/learning_stats/summary`;
    const unsubCal = onSnapshot(
      doc(db, 'users', uid, 'learning_stats', 'summary'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setCalibration({
            ownerId: String(d.ownerId),
            cryptoWins: Number(d.cryptoWins) || 0,
            cryptoTotal: Number(d.cryptoTotal) || 0,
            sportsWins: Number(d.sportsWins) || 0,
            sportsTotal: Number(d.sportsTotal) || 0,
            aviatorWins: Number(d.aviatorWins) || 0,
            aviatorTotal: Number(d.aviatorTotal) || 0,
            totalAnalyses: Number(d.totalAnalyses) || 0,
            verifiedResearchCount: Number(d.verifiedResearchCount) || 0,
            adaptiveCautionFactor: Number(d.adaptiveCautionFactor) || 1.0,
            updatedAt: timestampToIso(d.updatedAt),
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, calPath);
      },
    );

    return () => {
      unsubMemories();
      unsubCal();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: clampText(displayName, 100) });
    },
    [],
  );

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const savePreferences = useCallback(
    async (prefs: Partial<UserPreferences>) => {
      if (!user) return;
      const uid = user.uid;
      const next: UserPreferences = {
        displayName: clampText(prefs.displayName ?? preferences?.displayName ?? 'Usuario', 100),
        riskProfile: prefs.riskProfile ?? preferences?.riskProfile ?? 'balanceado',
        capitalUsd: Math.max(100, Math.min(100000000, Number(prefs.capitalUsd ?? preferences?.capitalUsd ?? 10000))),
        dailyStopLossPct: Math.max(1, Math.min(50, Number(prefs.dailyStopLossPct ?? preferences?.dailyStopLossPct ?? 5))),
      };
      setPreferences(next);
      try {
        await updateDoc(doc(db, 'users', uid), {
          ...next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [user, preferences],
  );

  const saveMemoryNode = useCallback(
    async (input: SaveMemoryInput): Promise<MemoryNode> => {
      const cleanId = sanitizeId(`mem_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
      // Auto-link to up to 3 recent nodes (preferring same category for synaptic web clusters)
      const sameCat = memories.filter((m) => m.category === input.category).slice(0, 2);
      const crossCat = memories.filter((m) => m.category !== input.category).slice(0, 1);
      const autoLinks = Array.from(
        new Set([...(input.relatedIds ?? []), ...sameCat.map((m) => m.id), ...crossCat.map((m) => m.id)]),
      )
        .map(sanitizeId)
        .slice(0, 8);

      const safeUrls = sanitizeUrlList(input.sourceUrls ?? [], 6);
      const node: MemoryNode = {
        id: cleanId,
        ownerId: user?.uid ?? 'preview',
        title: clampText(input.title, 140) || 'Análisis guardado',
        summary: clampText(input.summary, 1500) || 'Sin resumen.',
        category: input.category,
        verdict: input.verdict,
        confidence: Math.max(0, Math.min(100, Math.round(input.confidence))),
        outcome: 'pendiente',
        sourceLabel: clampText(input.sourceLabel, 120) || 'Análisis cuantitativo',
        sourceUrls: safeUrls,
        relatedIds: autoLinks,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (!user) {
        setMemories((prev) => [node, ...prev].slice(0, 60));
        setCalibration((prev) => ({
          ...prev,
          totalAnalyses: prev.totalAnalyses + 1,
          verifiedResearchCount:
            prev.verifiedResearchCount + (safeUrls.length > 0 || input.category === 'investigacion' ? 1 : 0),
          updatedAt: new Date().toISOString(),
        }));
        return node;
      }

      const uid = user.uid;
      const docPath = `users/${uid}/memories/${cleanId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'memories', cleanId), {
          ownerId: uid,
          title: node.title,
          summary: node.summary,
          category: node.category,
          verdict: node.verdict,
          confidence: node.confidence,
          outcome: 'pendiente',
          sourceLabel: node.sourceLabel,
          sourceUrls: node.sourceUrls,
          relatedIds: node.relatedIds,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Update calibration counters
        const nextTotalAnalyses = calibration.totalAnalyses + 1;
        const nextResearch =
          calibration.verifiedResearchCount +
          (node.sourceUrls.length > 0 || node.category === 'investigacion' ? 1 : 0);

        await updateDoc(doc(db, 'users', uid, 'learning_stats', 'summary'), {
          totalAnalyses: nextTotalAnalyses,
          verifiedResearchCount: nextResearch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      }

      return node;
    },
    [user, memories, calibration],
  );

  const recordMemoryOutcome = useCallback(
    async (memoryId: string, outcome: MemoryOutcome) => {
      const target = memories.find((m) => m.id === memoryId);
      if (!target || target.outcome === outcome) return;

      // Compute updated self-learning metrics
      let { cryptoWins, cryptoTotal, sportsWins, sportsTotal, aviatorWins, aviatorTotal } = calibration;

      const adjust = (wins: number, total: number): [number, number] => {
        let w = wins;
        let t = total;
        if (target.outcome === 'acierto') {
          w = Math.max(0, w - 1);
          t = Math.max(0, t - 1);
        } else if (target.outcome === 'fallo') {
          t = Math.max(0, t - 1);
        }
        if (outcome === 'acierto') {
          w += 1;
          t += 1;
        } else if (outcome === 'fallo') {
          t += 1;
        }
        return [w, Math.max(w, t)];
      };

      if (target.category === 'cripto') [cryptoWins, cryptoTotal] = adjust(cryptoWins, cryptoTotal);
      if (target.category === 'deportes') [sportsWins, sportsTotal] = adjust(sportsWins, sportsTotal);
      if (target.category === 'aviator') [aviatorWins, aviatorTotal] = adjust(aviatorWins, aviatorTotal);

      const overallTotal = cryptoTotal + sportsTotal + aviatorTotal;
      const overallWins = cryptoWins + sportsWins + aviatorWins;
      const winRate = overallTotal >= 2 ? overallWins / overallTotal : 0.6;
      // Adaptive caution factor: raises caution (>1.0) if recent winRate falls below 55%, relaxes slightly if > 70%
      const adaptiveCautionFactor = Number(
        Math.max(0.8, Math.min(1.8, 1.0 + (0.6 - winRate) * 1.4)).toFixed(2),
      );

      if (!user) {
        setMemories((prev) =>
          prev.map((m) =>
            m.id === memoryId ? { ...m, outcome, updatedAt: new Date().toISOString() } : m,
          ),
        );
        setCalibration((prev) => ({
          ...prev,
          cryptoWins,
          cryptoTotal,
          sportsWins,
          sportsTotal,
          aviatorWins,
          aviatorTotal,
          adaptiveCautionFactor,
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      const uid = user.uid;
      try {
        await updateDoc(doc(db, 'users', uid, 'memories', memoryId), {
          outcome,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'users', uid, 'learning_stats', 'summary'), {
          cryptoWins,
          cryptoTotal,
          sportsWins,
          sportsTotal,
          aviatorWins,
          aviatorTotal,
          adaptiveCautionFactor,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/memories/${memoryId}`);
      }
    },
    [user, memories, calibration],
  );

  const deleteMemoryNode = useCallback(
    async (memoryId: string) => {
      if (!user) {
        setMemories((prev) => prev.filter((m) => m.id !== memoryId));
        return;
      }
      const uid = user.uid;
      try {
        await deleteDoc(doc(db, 'users', uid, 'memories', memoryId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/memories/${memoryId}`);
      }
    },
    [user],
  );

  const saveStarterNodesToCloud = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    try {
      for (const node of BASELINE_PREVIEW_MEMORIES) {
        const cleanId = sanitizeId(node.id);
        await setDoc(doc(db, 'users', uid, 'memories', cleanId), {
          ownerId: uid,
          title: node.title,
          summary: node.summary,
          category: node.category,
          verdict: node.verdict,
          confidence: node.confidence,
          outcome: 'pendiente',
          sourceLabel: node.sourceLabel,
          sourceUrls: [],
          relatedIds: node.relatedIds.map(sanitizeId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/memories`);
    }
  }, [user]);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      authReady,
      preferences,
      memories,
      calibration,
      isPreviewMode: !user,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      logout,
      savePreferences,
      saveMemoryNode,
      recordMemoryOutcome,
      deleteMemoryNode,
      saveStarterNodesToCloud,
    }),
    [
      user,
      authReady,
      preferences,
      memories,
      calibration,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      logout,
      savePreferences,
      saveMemoryNode,
      recordMemoryOutcome,
      deleteMemoryNode,
      saveStarterNodesToCloud,
    ],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase debe usarse dentro de FirebaseProvider');
  return ctx;
}
