import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Search,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext.tsx';
import type { MemoryCategory, MemoryNode } from '../types.ts';
import ChartLegend from './ChartLegend.tsx';

interface UniverseMemoryViewProps {
  onOpenAuth: () => void;
}

const CATEGORY_META: Record<
  MemoryCategory,
  { label: string; hex: number; cssColor: string; dotClass: string; angleBase: number }
> = {
  cripto: {
    label: 'Criptoactivos',
    hex: 0x6fa8c8,
    cssColor: '#6FA8C8',
    dotClass: 'bg-[#6FA8C8]',
    angleBase: 0,
  },
  deportes: {
    label: 'BetPlay y WPlay',
    hex: 0x7ab39f,
    cssColor: '#7AB39F',
    dotClass: 'bg-[#7AB39F]',
    angleBase: (Math.PI * 2) / 5,
  },
  aviator: {
    label: 'Aviator',
    hex: 0xc9ae84,
    cssColor: '#C9AE84',
    dotClass: 'bg-[#C9AE84]',
    angleBase: ((Math.PI * 2) / 5) * 2,
  },
  investigacion: {
    label: 'Investigación Web',
    hex: 0x9f95b8,
    cssColor: '#9F95B8',
    dotClass: 'bg-[#9F95B8]',
    angleBase: ((Math.PI * 2) / 5) * 3,
  },
  riesgo: {
    label: 'Control de Riesgo',
    hex: 0xb8939a,
    cssColor: '#B8939A',
    dotClass: 'bg-[#B8939A]',
    angleBase: ((Math.PI * 2) / 5) * 4,
  },
};

function computeNodePosition(node: MemoryNode, index: number, totalInCategory: number): THREE.Vector3 {
  const meta = CATEGORY_META[node.category];
  const spread = 0.72;
  const localRatio = totalInCategory > 1 ? index / (totalInCategory - 1) - 0.5 : 0;
  const theta = meta.angleBase + localRatio * spread + Math.sin(index * 2.1) * 0.14;
  // Confidence places stronger verified knowledge closer to the glowing core web ring
  const confidenceNorm = Math.max(0.25, Math.min(1, node.confidence / 100));
  const radius = 3.2 + (1 - confidenceNorm) * 4.4 + (index % 3) * 0.95;
  const phi = (index % 2 === 0 ? 1 : -1) * (0.28 + (index % 4) * 0.24);
  const y = Math.sin(phi) * radius * 0.62;
  const rXZ = Math.cos(phi) * radius;
  return new THREE.Vector3(Math.cos(theta) * rXZ, y, Math.sin(theta) * rXZ);
}

// Reusable temp vectors for GC-free animation updates
const _tempMat = new THREE.Matrix4();
const _tempPos = new THREE.Vector3();
const _tempScale = new THREE.Vector3();
const _tempQuat = new THREE.Quaternion();
const _tempColor = new THREE.Color();

export default function UniverseMemoryView({ onOpenAuth }: UniverseMemoryViewProps) {
  const {
    user,
    memories,
    calibration,
    isPreviewMode,
    saveMemoryNode,
    recordMemoryOutcome,
    deleteMemoryNode,
    saveStarterNodesToCloud,
  } = useFirebase();

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(memories[0]?.id ?? null);
  const [categoryFilter, setCategoryFilter] = useState<'TODAS' | MemoryCategory>('TODAS');
  const [dockOpen, setDockOpen] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const autoOrbitRef = useRef(true);
  autoOrbitRef.current = autoOrbit;

  // Live research form
  const [researchTopic, setResearchTopic] = useState('');
  const [researchCategory, setResearchCategory] = useState<MemoryCategory>('cripto');
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);
  const [researchStatus, setResearchStatus] = useState<string | null>(null);

  // Sync filtered memories for Three.js scene
  const filteredMemories = useMemo(
    () =>
      categoryFilter === 'TODAS'
        ? memories
        : memories.filter((m) => m.category === categoryFilter),
    [memories, categoryFilter],
  );

  const selectedMemory =
    memories.find((m) => m.id === selectedId) ?? filteredMemories[0] ?? null;

  const sceneDataRef = useRef<{
    rebuild?: (items: MemoryNode[], activeId: string | null) => void;
    resetView?: () => void;
    focusNode?: (id: string) => void;
  }>({});

  const onSelectCallbackRef = useRef<(id: string) => void>(() => {});
  onSelectCallbackRef.current = (id: string) => setSelectedId(id);

  // Mount Three.js 3D Universe Spiderweb once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b101b);
    scene.fog = new THREE.FogExp2(0x0b101b, 0.022);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 160);
    camera.position.set(0, 6.4, 15.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    // Studio soft environment reflections for metallic/glass memory orbs & rings
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Calm warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight(0xb8cbe0, 0x161f2e, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf3e4cc, 1.35);
    keyLight.position.set(10, 12, 9);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8aaec9, 0.8);
    rimLight.position.set(-10, -4, -10);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5.5;
    controls.maxDistance = 30;
    controls.autoRotate = false;

    // Cancel camera glide if user grabs the scene
    let targetCamPos: THREE.Vector3 | null = null;
    controls.addEventListener('start', () => {
      targetCamPos = null;
    });

    // Distant Universe Starfield via InstancedMesh (pleasant muted tones)
    const starCount = 220;
    const starGeo = new THREE.SphereGeometry(0.055, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
    });
    const starsMesh = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const starPalette = [0xc9d6e8, 0xb8cbe0, 0xd9cbb8, 0xbcb3d1, 0x9bb7b0];
    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      _tempPos.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.sin(phi) * Math.sin(theta),
        r * Math.cos(phi),
      );
      const s = 0.45 + Math.random() * 1.15;
      _tempScale.set(s, s, s);
      _tempMat.compose(_tempPos, _tempQuat, _tempScale);
      starsMesh.setMatrixAt(i, _tempMat);
      _tempColor.setHex(starPalette[i % starPalette.length]);
      starsMesh.setColorAt(i, _tempColor);
    }
    starsMesh.computeBoundingSphere();
    scene.add(starsMesh);

    // Central Nucleus (composite 4-part procedural group)
    const coreGroup = new THREE.Group();
    const coreInner = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.72, 2),
      new THREE.MeshStandardMaterial({
        color: 0xdce4ee,
        emissive: 0x3b4d66,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.35,
      }),
    );
    const coreShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.02, 1),
      new THREE.MeshBasicMaterial({
        color: 0x8ea8c2,
        wireframe: true,
        transparent: true,
        opacity: 0.28,
      }),
    );
    const gimbalA = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.022, 10, 64),
      new THREE.MeshStandardMaterial({
        color: 0xaab7c7,
        roughness: 0.28,
        metalness: 0.8,
      }),
    );
    gimbalA.rotation.x = Math.PI / 2.6;
    const gimbalB = new THREE.Mesh(
      new THREE.TorusGeometry(1.68, 0.018, 10, 64),
      new THREE.MeshStandardMaterial({
        color: 0x99a9bc,
        roughness: 0.32,
        metalness: 0.72,
      }),
    );
    gimbalB.rotation.y = Math.PI / 3;
    gimbalB.rotation.x = Math.PI / 5;
    coreGroup.add(coreInner, coreShell, gimbalA, gimbalB);
    scene.add(coreGroup);

    // Harmonic Spiderweb Structural Rings & Meridians (cosmic web architecture)
    const webScaffold = new THREE.Group();
    const webLineMat = new THREE.LineBasicMaterial({
      color: 0x627791,
      transparent: true,
      opacity: 0.22,
    });
    const ringRadii = [3.6, 5.8, 8.2];
    ringRadii.forEach((rad) => {
      const pts: THREE.Vector3[] = [];
      const segs = 72;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      webScaffold.add(new THREE.Line(g, webLineMat));
    });

    // Radial spokes (10 spokes like a universe spiderweb)
    for (let s = 0; s < 10; s++) {
      const a = (s / 10) * Math.PI * 2;
      const pts = [
        new THREE.Vector3(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4),
        new THREE.Vector3(Math.cos(a) * 8.4, 0, Math.sin(a) * 8.4),
      ];
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      webScaffold.add(new THREE.Line(g, webLineMat));
    }

    // Two delicate tilted meridian rings for 3D depth
    const meridianMat = new THREE.LineBasicMaterial({
      color: 0x7b8ea8,
      transparent: true,
      opacity: 0.14,
    });
    [0, Math.PI / 2].forEach((rotY) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * 8.2, Math.sin(a) * 4.5, 0));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(g, meridianMat);
      line.rotation.y = rotY;
      webScaffold.add(line);
    });
    scene.add(webScaffold);

    // Dynamic Memory Nodes & Synaptic Filaments Group
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const clickableMeshes: THREE.Mesh[] = [];
    const nodePositions = new Map<string, THREE.Vector3>();
    const disposables: { dispose: () => void }[] = [];

    const clearDynamic = () => {
      while (dynamicGroup.children.length > 0) {
        dynamicGroup.remove(dynamicGroup.children[0]);
      }
      clickableMeshes.length = 0;
      nodePositions.clear();
      while (disposables.length > 0) {
        disposables.pop()?.dispose();
      }
    };

    const rebuildNodes = (items: MemoryNode[], activeId: string | null) => {
      clearDynamic();

      // Count per category for balanced radial spacing
      const catBuckets = new Map<MemoryCategory, MemoryNode[]>();
      items.forEach((m) => {
        const list = catBuckets.get(m.category) ?? [];
        list.push(m);
        catBuckets.set(m.category, list);
      });

      // Place each memory node
      catBuckets.forEach((bucket, cat) => {
        const meta = CATEGORY_META[cat];
        bucket.forEach((node, idx) => {
          const pos = computeNodePosition(node, idx, bucket.length);
          nodePositions.set(node.id, pos);

          const isSelected = node.id === activeId;
          const nodeGroup = new THREE.Group();
          nodeGroup.position.copy(pos);

          const size = 0.24 + (node.confidence / 100) * 0.22 + (isSelected ? 0.12 : 0);
          const orbGeo = new THREE.SphereGeometry(size, 22, 22);
          const orbMat = new THREE.MeshStandardMaterial({
            color: meta.hex,
            emissive: meta.hex,
            emissiveIntensity: isSelected ? 0.55 : 0.22,
            roughness: 0.32,
            metalness: 0.28,
          });
          const orb = new THREE.Mesh(orbGeo, orbMat);
          orb.userData.memoryId = node.id;
          nodeGroup.add(orb);
          clickableMeshes.push(orb);
          disposables.push(orbGeo, orbMat);

          // Outer delicate ring for verified/selected/high-confidence nodes
          if (isSelected || node.verdict === 'VERIFICADO' || node.outcome === 'acierto') {
            const haloGeo = new THREE.TorusGeometry(size + 0.14, 0.018, 8, 32);
            const haloMat = new THREE.MeshStandardMaterial({
              color:
                node.outcome === 'acierto'
                  ? 0x8cc2ac
                  : isSelected
                    ? 0xe2e8f0
                    : meta.hex,
              roughness: 0.25,
              metalness: 0.7,
              transparent: true,
              opacity: isSelected ? 0.9 : 0.55,
            });
            const halo = new THREE.Mesh(haloGeo, haloMat);
            halo.rotation.x = Math.PI / 2.2;
            nodeGroup.add(halo);
            disposables.push(haloGeo, haloMat);
          }

          dynamicGroup.add(nodeGroup);

          // Silk radial filament connecting node to central nucleus
          const mid = pos.clone().multiplyScalar(0.5);
          mid.y += 0.45;
          const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), mid, pos);
          const radialGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(20));
          const radialMat = new THREE.LineBasicMaterial({
            color: meta.hex,
            transparent: true,
            opacity: isSelected ? 0.7 : 0.28,
          });
          dynamicGroup.add(new THREE.Line(radialGeo, radialMat));
          disposables.push(radialGeo, radialMat);
        });
      });

      // Cross-node spiderweb synaptic threads linking relatedIds
      const linkedPairs = new Set<string>();
      items.forEach((node) => {
        const from = nodePositions.get(node.id);
        if (!from) return;
        node.relatedIds.forEach((relId) => {
          const to = nodePositions.get(relId);
          if (!to || relId === node.id) return;
          const key = [node.id, relId].sort().join('__');
          if (linkedPairs.has(key)) return;
          linkedPairs.add(key);

          const mid = from.clone().add(to).multiplyScalar(0.5);
          mid.multiplyScalar(1.06);
          const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
          const edgeGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(18));
          const highlight = node.id === activeId || relId === activeId;
          const edgeMat = new THREE.LineBasicMaterial({
            color: highlight ? 0xcad6e6 : 0x7e93ad,
            transparent: true,
            opacity: highlight ? 0.65 : 0.24,
          });
          dynamicGroup.add(new THREE.Line(edgeGeo, edgeMat));
          disposables.push(edgeGeo, edgeMat);
        });
      });
    };

    sceneDataRef.current.rebuild = rebuildNodes;
    sceneDataRef.current.resetView = () => {
      targetCamPos = new THREE.Vector3(0, 6.4, 15.2);
    };
    sceneDataRef.current.focusNode = (id: string) => {
      const p = nodePositions.get(id);
      if (p) {
        const offset = p.clone().normalize().multiplyScalar(5.5);
        targetCamPos = p.clone().add(offset).add(new THREE.Vector3(0, 2.2, 0));
      }
    };

    // Raycasting for click selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const memoryId = hits[0].object.userData.memoryId as string | undefined;
        if (memoryId) onSelectCallbackRef.current(memoryId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Resize handling
    const handleResize = () => {
      if (!container) return;
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw > 0 && nh > 0) {
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop paced properly for software WebGL
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());

      gimbalA.rotation.z += dt * 0.25;
      gimbalB.rotation.y -= dt * 0.18;
      coreShell.rotation.y += dt * 0.12;

      if (autoOrbitRef.current && !targetCamPos) {
        const rotSpeed = dt * 0.06;
        dynamicGroup.rotation.y += rotSpeed;
        webScaffold.rotation.y += rotSpeed * 0.4;
      }

      if (targetCamPos) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPos.x, 4, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPos.y, 4, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPos.z, 4, dt);
        if (camera.position.distanceTo(targetCamPos) < 0.12) {
          targetCamPos = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    rebuildNodes(filteredMemories, selectedId);
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      clearDynamic();
      controls.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Refresh 3D nodes & filaments whenever memories, filter, or selection change
  useEffect(() => {
    sceneDataRef.current.rebuild?.(filteredMemories, selectedMemory?.id ?? null);
  }, [filteredMemories, selectedMemory?.id]);

  const handleResearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResearchError(null);
    setResearchStatus(null);
    const trimmed = researchTopic.trim();
    if (trimmed.length < 3) {
      setResearchError('Escribe un tema o activo para investigar (mínimo 3 caracteres).');
      return;
    }
    setResearchLoading(true);
    try {
      const res = await fetch('/api/agent/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: trimmed, category: researchCategory }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo completar la investigación verificada.');
      }
      const saved = await saveMemoryNode({
        title: data.title,
        summary: data.summary,
        category: data.category,
        verdict: data.verdict,
        confidence: data.confidence,
        sourceLabel: data.sourceLabel,
        sourceUrls: data.sourceUrls,
      });
      setSelectedId(saved.id);
      setResearchTopic('');
      setResearchStatus(
        user
          ? 'Investigación verificada y guardada permanentemente en tu memoria 3D.'
          : 'Investigación verificada añadida a tu red local. Inicia sesión para guardarla en la nube.',
      );
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Error al investigar.');
    } finally {
      setResearchLoading(false);
    }
  };

  const totalFeedback =
    calibration.cryptoTotal + calibration.sportsTotal + calibration.aviatorTotal;
  const totalWins =
    calibration.cryptoWins + calibration.sportsWins + calibration.aviatorWins;
  const globalAccuracy =
    totalFeedback > 0 ? Math.round((totalWins / totalFeedback) * 100) : null;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-50">
            Memoria de Aprendizaje en el Universo 3D
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Red tridimensional tipo telaraña donde cada esfera almacena un análisis, investigación web verificada o resultado real aprendido. Gira, acerca o haz clic en cualquier nodo para inspeccionarlo y retroalimentar el autoaprendizaje.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {isPreviewMode ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              Iniciar sesión para guardar memoria
            </button>
          ) : (
            memories.length === 0 && (
              <button
                type="button"
                onClick={saveStarterNodesToCloud}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
              >
                Cargar 5 principios base en mi nube
              </button>
            )
          )}
        </div>
      </div>

      {/* Self-Learning Calibration KPI Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Nodos en Memoria</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-50">
            {memories.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {isPreviewMode ? 'Vista previa local' : 'Sincronizado en Firestore'}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Investigaciones Verificadas</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#9F95B8]">
            {calibration.verifiedResearchCount}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Con respaldo de búsqueda web
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Precisión Validada</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#7AB39F]">
            {globalAccuracy !== null ? `${globalAccuracy}%` : 'En calibración'}
          </div>
          <div className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
            {totalFeedback > 0
              ? `${totalWins} aciertos / ${totalFeedback} evaluaciones`
              : 'Marca resultados abajo para entrenar'}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-4">
          <div className="text-xs text-slate-400">Factor de Cautela Adaptativo</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#C9AE84]">
            {calibration.adaptiveCautionFactor.toFixed(2)}x
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {calibration.adaptiveCautionFactor > 1.05
              ? 'Modo más conservador activo'
              : calibration.adaptiveCautionFactor < 0.95
                ? 'Confianza calibrada favorable'
                : 'Equilibrio base (1.00x)'}
          </div>
        </div>
      </div>

      {/* 3D Universe Spiderweb Viewport (Full Unobstructed Center + Collapsible Bottom Dock) */}
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl overflow-hidden">
        <div className="relative w-full h-[460px] sm:h-[520px] bg-[#0B101B]">
          {/* Dedicated empty container for Three.js canvas */}
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Minimal Top-Left Label (zero side occlusion) */}
          <div className="pointer-events-none absolute top-4 left-4 text-xs text-slate-300 bg-[#0B101B]/80 border border-slate-800/90 px-3 py-1.5 rounded-lg">
            Arrastra para rotar · Rueda para zoom · Clic en un nodo para inspeccionar
          </div>

          {/* Collapsible Bottom Control Dock (no backdrop-filter over WebGL!) */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(920px,94%)] flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDockOpen((prev) => !prev)}
              className="px-3 py-1 rounded-md bg-[#111827] border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-slate-100 flex items-center gap-1"
            >
              {dockOpen ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Ocultar controles</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Mostrar controles</span>
                </>
              )}
            </button>

            {dockOpen && (
              <div className="w-full bg-[#111827]/95 border border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('TODAS')}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      categoryFilter === 'TODAS'
                        ? 'bg-slate-700 text-slate-50'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Todas ({memories.length})
                  </button>
                  {(Object.keys(CATEGORY_META) as MemoryCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                        categoryFilter === cat
                          ? 'bg-slate-700 text-slate-50'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_META[cat].dotClass}`}
                      />
                      <span>{CATEGORY_META[cat].label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoOrbit((prev) => !prev)}
                    className="px-2.5 py-1.5 text-xs rounded-md bg-[#0B111A] border border-slate-800 text-slate-300 hover:text-slate-100 whitespace-nowrap"
                  >
                    {autoOrbit ? 'Pausar rotación' : 'Rotar universo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => sceneDataRef.current.resetView?.()}
                    className="px-2.5 py-1.5 text-xs rounded-md bg-[#0B111A] border border-slate-800 text-slate-300 hover:text-slate-100 whitespace-nowrap"
                  >
                    Centrar cámara
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Educational Legend Below Canvas */}
        <div className="px-6 pb-5 bg-[#111827]">
          <ChartLegend
            items={[
              {
                colorClass: 'bg-[#6FA8C8]',
                label: 'Criptoactivos',
                meaning: 'Análisis técnicos de monedas (BTC, ETH, SOL, etc.) y niveles de entrada.',
              },
              {
                colorClass: 'bg-[#7AB39F]',
                label: 'BetPlay y WPlay',
                meaning: 'Pronósticos deportivos, movimientos de cuota y valor esperado (EV+).',
              },
              {
                colorClass: 'bg-[#C9AE84]',
                label: 'Aviator',
                meaning: 'Observaciones de probabilidad, rachas y pruebas de backtesting.',
              },
              {
                colorClass: 'bg-[#9F95B8]',
                label: 'Investigación Web',
                meaning: 'Datos verificados en vivo mediante búsqueda web con enlaces fuente.',
              },
              {
                colorClass: 'bg-[#B8939A]',
                label: 'Control de Riesgo',
                meaning: 'Reglas de Kelly, stop-loss y preservación de capital aprendidas.',
              },
            ]}
            explanation="El núcleo central representa el motor de aprendizaje. Los anillos orbitales y los filamentos forman una telaraña que conecta análisis relacionados. Cuanto más grande y cercana al centro esté una esfera, mayor es su nivel de confianza verificada. Las esferas con anillo exterior fueron verificadas o confirmadas como aciertos."
          />
        </div>
      </div>

      {/* Bottom Split: Verified Research Input + Selected Node Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Web Research Form (5 cols) */}
        <div className="xl:col-span-5 bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Sparkles className="w-4 h-4 text-[#9F95B8]" />
            <h2 className="font-display text-base font-semibold text-slate-100">
              Investigar y Memorizar con Verificación Web
            </h2>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            El bot busca información real y actual en la web, extrae las fuentes citadas y crea un nuevo nodo conectado en tu telaraña 3D de aprendizaje.
          </p>

          <form onSubmit={handleResearchSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="research-topic" className="block text-xs text-slate-400">
                Tema, criptoactivo o partido a investigar
              </label>
              <input
                id="research-topic"
                type="text"
                value={researchTopic}
                onChange={(e) => setResearchTopic(e.target.value)}
                placeholder="Ej: Dominancia BTC y flujos ETF esta semana"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B111A] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={researchCategory}
                onChange={(e) => setResearchCategory(e.target.value as MemoryCategory)}
                aria-label="Categoría del nodo de memoria"
                className="flex-1 px-3 py-2.5 rounded-lg bg-[#0B111A] border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="cripto">Criptoactivos</option>
                <option value="deportes">BetPlay y WPlay</option>
                <option value="aviator">Aviator</option>
                <option value="investigacion">Investigación General</option>
                <option value="riesgo">Gestión de Riesgo</option>
              </select>

              <button
                type="submit"
                disabled={researchLoading || researchTopic.trim().length < 3}
                className="px-4 py-2.5 rounded-lg bg-[#9F95B8] hover:bg-[#b1a8c9] text-slate-950 text-xs font-semibold transition-colors flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{researchLoading ? 'Investigando...' : 'Investigar y Guardar'}</span>
              </button>
            </div>
          </form>

          {researchError && (
            <div className="p-3 rounded-lg bg-red-950/40 border border-red-800/60 text-xs text-red-200">
              {researchError}
            </div>
          )}
          {researchStatus && (
            <div className="p-3 rounded-lg bg-emerald-950/35 border border-emerald-800/60 text-xs text-emerald-200">
              {researchStatus}
            </div>
          )}
        </div>

        {/* Selected Memory Node Inspector & Self-Learning Feedback (7 cols) */}
        <div className="xl:col-span-7 bg-[#111827] border border-slate-800/90 rounded-xl p-6 space-y-4">
          {selectedMemory ? (
            <>
              <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${CATEGORY_META[selectedMemory.category].dotClass}`}
                      />
                      {CATEGORY_META[selectedMemory.category].label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedMemory.sourceLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Confianza {selectedMemory.confidence}%
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-50 mt-1">
                    {selectedMemory.title}
                  </h3>
                </div>

                {!selectedMemory.id.startsWith('base-') && (
                  <button
                    type="button"
                    onClick={() => deleteMemoryNode(selectedMemory.id)}
                    aria-label="Eliminar memoria"
                    className="p-2 rounded-md text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                {selectedMemory.summary}
              </p>

              {/* Verified Web Sources */}
              {selectedMemory.sourceUrls.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <div className="text-xs font-medium text-slate-300">
                    Fuentes verificadas utilizadas:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedMemory.sourceUrls.map((url) => {
                      let hostname = url;
                      try {
                        hostname = new URL(url).hostname.replace(/^www\./, '');
                      } catch {
                        // fallback raw
                      }
                      return (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0B111A] border border-slate-800 text-xs text-sky-400 hover:text-sky-300 hover:border-slate-700 transition-colors"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>{hostname}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Self-Learning Outcome Feedback Controls */}
              <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-400">
                  <strong className="text-slate-200">Retroalimentar autoaprendizaje:</strong>{' '}
                  ¿Qué ocurrió en la realidad con este análisis?
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => recordMemoryOutcome(selectedMemory.id, 'acierto')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 border ${
                      selectedMemory.outcome === 'acierto'
                        ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                        : 'bg-[#0B111A] border-slate-800 text-slate-300 hover:border-emerald-700'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Acierto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => recordMemoryOutcome(selectedMemory.id, 'fallo')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 border ${
                      selectedMemory.outcome === 'fallo'
                        ? 'bg-red-500/20 border-red-500/60 text-red-300'
                        : 'bg-[#0B111A] border-slate-800 text-slate-300 hover:border-red-700'
                    }`}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Error</span>
                  </button>
                  {selectedMemory.outcome !== 'pendiente' && (
                    <button
                      type="button"
                      onClick={() => recordMemoryOutcome(selectedMemory.id, 'pendiente')}
                      aria-label="Restablecer estado"
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="py-10 text-center text-sm text-slate-400">
              Selecciona cualquier esfera en la telaraña 3D para explorar su contenido y validar su resultado.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
