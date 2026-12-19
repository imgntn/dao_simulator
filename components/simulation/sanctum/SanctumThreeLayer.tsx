'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SimulationSnapshot } from '@/lib/browser/worker-protocol';
import type { ThreeRendererStats } from '@/lib/browser/renderer-stats';
import type { VisualAgentDraw, VisualArchetype, VisualLayoutRequest, VisualQuality, VisualSceneDraw } from '@/lib/browser/visual-layout-protocol';
import { toVisualAgentInput } from '@/lib/browser/visual-layout-protocol';
import { getVisibleSceneBounds } from './sanctum-camera';

declare global {
  interface Window {
    __daoRendererDiagnostics?: {
      created: number;
      disposed: number;
      active: number;
      renderer: 'three';
      lastStats: ThreeRendererStats | null;
      lifecycle: Array<{ event: 'create' | 'dispose'; active: number; at: number }>;
    };
  }
}

interface SanctumThreeLayerProps {
  snapshot: SimulationSnapshot;
  ceremonies: Map<string, number>;
  shelving: Set<string>;
  selectedAgentId: string | null;
  labelsVisible: boolean;
  showDelegations: boolean;
  quality: VisualQuality;
  zoom: number;
  pan: { x: number; y: number };
  onInspectAgent: (agentId: string) => void;
  onHoverAgent?: (agent: VisualAgentDraw | null) => void;
  onSelectedAgentPosition?: (position: { x: number; y: number } | null) => void;
  onVisualStats?: (stats: ThreeRendererStats | null) => void;
  onRendererError?: () => void;
}

const VIEWBOX = { x: -500, y: -320, width: 1000, height: 640 };
const MAX_AGENTS = 512;
const MAX_VOTES = 512;
const MAX_GLOWS = 256;
const MAX_EVENT_PARTICLES = 96;
const MAX_DELEGATION_SEGMENTS = 512;
const MAX_STORM_SEGMENTS = 64;

const ARCHETYPE_COLORS: Record<VisualArchetype, number> = {
  governance: 0xb068f8,
  treasury: 0x20d8c0,
  craft: 0xff9040,
  council: 0xf0b830,
  passive: 0xa888e8,
};

const VOTE_FOR = 0xd86018;
const VOTE_AGAINST = 0x7050b8;
const GOLD = 0xe8c050;
const ATTACKER_RED = 0xf43f5e;

export function SanctumThreeLayer({
  snapshot,
  ceremonies,
  shelving,
  selectedAgentId,
  labelsVisible,
  showDelegations,
  quality,
  zoom,
  pan,
  onInspectAgent,
  onHoverAgent,
  onSelectedAgentPosition,
  onVisualStats,
  onRendererError,
}: SanctumThreeLayerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const sceneDrawRef = useRef<VisualSceneDraw | null>(null);
  const runtimeRef = useRef<ThreeRuntime | null>(null);
  const hoverIdRef = useRef<string | null>(null);
  const qualityRef = useRef(quality);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  const pendingDrawRef = useRef<VisualSceneDraw | null>(null);
  const frameRef = useRef<number | null>(null);
  const pickFrameRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{ x: number; y: number; target: HTMLDivElement } | null>(null);
  const lastRenderSampleRef = useRef({ at: 0, count: 0, fps: 0 });
  const [sceneDraw, setSceneDraw] = useState<VisualSceneDraw | null>(null);

  const ceremoniesPayload = useMemo(() => Array.from(ceremonies.entries()), [ceremonies]);
  const shelvingPayload = useMemo(() => Array.from(shelving.values()), [shelving]);
  const agentsPayload = useMemo(() => snapshot.agents.map(toVisualAgentInput), [snapshot.agents]);
  const agentsKey = useMemo(() => snapshot.agents.map(agent => `${agent.id}:${agent.type}`).join('|'), [snapshot.agents]);

  const publishStats = useCallback((runtime: ThreeRuntime, draw: VisualSceneDraw, bufferUpdateMs: number, renderMs: number) => {
    const now = performance.now();
    const sample = lastRenderSampleRef.current;
    if (sample.at === 0) sample.at = now;
    sample.count += 1;
    const elapsed = now - sample.at;
    if (elapsed >= 750) {
      sample.fps = sample.count / (elapsed / 1000);
      sample.count = 0;
      sample.at = now;
    }
    const stats: ThreeRendererStats = {
      ...draw.stats,
      renderer: 'three',
      drawCalls: runtime.renderer.info.render.calls,
      triangles: runtime.renderer.info.render.triangles,
      geometries: runtime.renderer.info.memory.geometries,
      textures: runtime.renderer.info.memory.textures,
      bufferUpdateMs,
      renderMs,
      renderFps: sample.fps,
    };
    if (typeof window !== 'undefined') {
      const diagnostics = ensureRendererDiagnostics();
      diagnostics.lastStats = stats;
    }
    onVisualStats?.(stats);
  }, [onVisualStats]);

  const requestRender = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      const runtime = runtimeRef.current;
      const draw = pendingDrawRef.current ?? sceneDrawRef.current;
      if (!runtime || !draw) return;
      pendingDrawRef.current = null;
      const renderResult = renderRuntime(runtime, draw, qualityRef.current, zoomRef.current, panRef.current);
      publishStats(runtime, draw, renderResult.bufferUpdateMs, renderResult.renderMs);
    });
  }, [publishStats]);

  useEffect(() => {
    zoomRef.current = zoom;
    panRef.current = pan;
    requestRender();
  }, [zoom, pan, requestRender]);

  useEffect(() => {
    qualityRef.current = quality;
    requestRender();
  }, [quality, requestRender]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    try {
      const runtime = createRuntime(host);
      runtimeRef.current = runtime;
      const domEl = runtime.renderer.domElement;
      const handleContextLost = (event: Event) => {
        event.preventDefault();
        onRendererError?.();
      };
      const handleContextRestored = () => {
        requestRender();
      };
      domEl.addEventListener('webglcontextlost', handleContextLost, false);
      domEl.addEventListener('webglcontextrestored', handleContextRestored, false);

      const resizeObserver = new ResizeObserver(() => requestRender());
      resizeObserver.observe(host);
      requestRender();
      return () => {
        domEl.removeEventListener('webglcontextlost', handleContextLost);
        domEl.removeEventListener('webglcontextrestored', handleContextRestored);
        resizeObserver.disconnect();
        if (frameRef.current !== null) {
          cancelAnimationFrame(frameRef.current);
          frameRef.current = null;
        }
        if (pickFrameRef.current !== null) {
          cancelAnimationFrame(pickFrameRef.current);
          pickFrameRef.current = null;
        }
        disposeRuntime(runtime);
        runtimeRef.current = null;
        onVisualStats?.(null);
      };
    } catch (error) {
      console.error('[SanctumThreeLayer] WebGL renderer failed', error);
      onRendererError?.();
      return undefined;
    }
  }, [onRendererError, onVisualStats, requestRender]);

  useEffect(() => {
    const worker = new Worker(new URL('../../../lib/browser/visual-layout-worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<VisualSceneDraw>) => {
      if (event.data.requestId < requestIdRef.current) return;
      sceneDrawRef.current = event.data;
      pendingDrawRef.current = event.data;
      setSceneDraw(event.data);
      requestRender();
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [requestRender]);

  useEffect(() => {
    const worker = workerRef.current;
    const host = hostRef.current;
    if (!worker || !host) return;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const request: VisualLayoutRequest = {
      requestId: ++requestIdRef.current,
      step: snapshot.step,
      agentsKey,
      agents: agentsPayload,
      events: snapshot.recentEvents,
      blackSwanActive: snapshot.blackSwan.active,
      ceremonies: ceremoniesPayload,
      shelving: shelvingPayload,
      selectedAgentId,
      labelsVisible,
      showDelegations,
      quality,
      zoom,
      viewport: getVisibleSceneBounds(rect.width, rect.height, zoom, pan),
    };
    worker.postMessage(request);
  }, [
    agentsPayload,
    agentsKey,
    ceremoniesPayload,
    labelsVisible,
    pan,
    quality,
    selectedAgentId,
    shelvingPayload,
    showDelegations,
    snapshot.blackSwan.active,
    snapshot.recentEvents,
    snapshot.step,
    zoom,
  ]);

  useEffect(() => {
    if (!selectedAgentId || !sceneDraw) {
      onSelectedAgentPosition?.(null);
      return;
    }
    const selected = sceneDraw.agents.find(agent => agent.id === selectedAgentId);
    onSelectedAgentPosition?.(selected ? { x: selected.x, y: selected.y } : null);
  }, [onSelectedAgentPosition, sceneDraw, selectedAgentId]);

  const pickAgent = useCallback((clientX: number, clientY: number) => {
    const runtime = runtimeRef.current;
    const host = hostRef.current;
    const draw = sceneDrawRef.current;
    if (!runtime || !host || !draw) return null;
    const rect = host.getBoundingClientRect();
    runtime.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    runtime.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    runtime.raycaster.setFromCamera(runtime.pointer, runtime.camera);
    const intersections = runtime.raycaster.intersectObjects(Object.values(runtime.agentMeshes), false);
    const hit = intersections.find(item => item.instanceId !== undefined);
    if (!hit || hit.instanceId === undefined) return null;
    const mesh = hit.object as THREE.InstancedMesh;
    const id = runtime.pickIds.get(mesh.uuid)?.[hit.instanceId] ?? null;
    return id ? draw.agents.find(agent => agent.id === id) ?? null : null;
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    pendingPointerRef.current = { x: event.clientX, y: event.clientY, target: event.currentTarget };
    if (pickFrameRef.current !== null) return;
    pickFrameRef.current = requestAnimationFrame(() => {
      pickFrameRef.current = null;
      const pending = pendingPointerRef.current;
      if (!pending) return;
      const agent = pickAgent(pending.x, pending.y);
      const id = agent?.id ?? null;
      if (id === hoverIdRef.current) return;
      hoverIdRef.current = id;
      pending.target.style.cursor = id ? 'pointer' : 'inherit';
      onHoverAgent?.(agent);
    });
  }, [onHoverAgent, pickAgent]);

  const handlePointerLeave = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    pendingPointerRef.current = null;
    if (pickFrameRef.current !== null) {
      cancelAnimationFrame(pickFrameRef.current);
      pickFrameRef.current = null;
    }
    hoverIdRef.current = null;
    event.currentTarget.style.cursor = 'inherit';
    onHoverAgent?.(null);
  }, [onHoverAgent]);

  const handleClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const agent = pickAgent(event.clientX, event.clientY);
    if (agent) onInspectAgent(agent.id);
  }, [onInspectAgent, pickAgent]);

  const visibleLabelAgents = useMemo(() => {
    if (!labelsVisible || !sceneDraw) return [];
    return sceneDraw.agents
      .filter(a => a.highlighted || a.influenceRank > 0 || a.recentVote || a.inCeremony)
      .slice(0, 28);
  }, [labelsVisible, sceneDraw]);

  return (
    <div
      ref={hostRef}
      className="absolute inset-0 h-full w-full"
      aria-label="GPU-rendered agents and live simulation effects"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      style={{ pointerEvents: 'auto' }}
    >
      {visibleLabelAgents.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {visibleLabelAgents.map(agent => {
            const leftPct = 50 + (agent.x / VIEWBOX.width) * 100 * zoom + (pan.x / 10);
            const topPct = 50 + (agent.y / VIEWBOX.height) * 100 * zoom + (pan.y / 6.4);
            return (
              <span
                key={agent.id}
                className="absolute -translate-x-1/2 translate-y-2 rounded bg-black/65 px-1 py-0.5 font-mono text-[8px] leading-none text-[#E8C050] whitespace-nowrap"
                style={{ left: `${leftPct.toFixed(2)}%`, top: `${topPct.toFixed(2)}%` }}
              >
                {agent.type.slice(0, 4).toUpperCase()}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface ThreeRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  raycaster: THREE.Raycaster;
  pointer: THREE.Vector2;
  agentMeshes: Record<VisualArchetype, THREE.InstancedMesh>;
  glowMesh: THREE.InstancedMesh;
  voteForMesh: THREE.InstancedMesh;
  voteAgainstMesh: THREE.InstancedMesh;
  eventMesh: THREE.InstancedMesh;
  selectionRingMesh: THREE.Mesh;
  delegationLines: THREE.LineSegments;
  stormLines: THREE.LineSegments;
  delegationPositions: Float32Array;
  stormPositions: Float32Array;
  pickIds: Map<string, string[]>;
  lastWidth: number;
  lastHeight: number;
}

function createArchetypeTexture(archetype: VisualArchetype): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10, 6, 20, 0.85)';
  ctx.lineWidth = 3;

  if (archetype === 'governance') {
    // Owl / crown silhouette
    ctx.beginPath();
    ctx.arc(0, 4, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, -10);
    ctx.lineTo(-10, -24);
    ctx.lineTo(0, -14);
    ctx.lineTo(10, -24);
    ctx.lineTo(14, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (archetype === 'treasury') {
    // Faceted coin / diamond
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.lineTo(20, 0);
    ctx.lineTo(0, 23);
    ctx.lineTo(-20, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (archetype === 'craft') {
    // Hexagon builder sigil
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const x = Math.cos(a) * 20;
      const y = Math.sin(a) * 20;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (archetype === 'council') {
    // Shield silhouette
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(18, -14);
    ctx.lineTo(15, 8);
    ctx.lineTo(0, 23);
    ctx.lineTo(-15, 8);
    ctx.lineTo(-18, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Luminous moth / orb
    ctx.beginPath();
    ctx.ellipse(-10, 0, 12, 16, -0.3, 0, Math.PI * 2);
    ctx.ellipse(10, 0, 12, 16, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Expressive eyes
  ctx.fillStyle = '#080414';
  ctx.beginPath();
  ctx.arc(-6, -2, 2.5, 0, Math.PI * 2);
  ctx.arc(6, -2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createRuntime(host: HTMLDivElement): ThreeRuntime {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  // Keep the scene crisp without allowing high-DPI devices to multiply every
  // draw call beyond the interactive budget.
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.domElement.className = 'h-full w-full';
  renderer.domElement.style.display = 'block';
  host.appendChild(renderer.domElement);
  if (typeof window !== 'undefined') {
    const diagnostics = ensureRendererDiagnostics();
    diagnostics.created += 1;
    diagnostics.active += 1;
    diagnostics.lifecycle = [...diagnostics.lifecycle, { event: 'create' as const, active: diagnostics.active, at: performance.now() }].slice(-24);
  }

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-500, 500, 320, -320, 1, 2000);
  camera.position.set(0, 0, 1000);
  const agentGeometry = new THREE.PlaneGeometry(24, 24);
  const glowGeometry = new THREE.CircleGeometry(24, 24);
  const voteGeometry = new THREE.PlaneGeometry(7, 7);
  const eventGeometry = new THREE.RingGeometry(14, 22, 28);
  const pickIds = new Map<string, string[]>();
  const agentMeshes = Object.fromEntries(
    (Object.keys(ARCHETYPE_COLORS) as VisualArchetype[]).map(archetype => {
      const mesh = new THREE.InstancedMesh(
        agentGeometry,
        // Use white base color so Three.js instanceColor is not darkened by multiplication
        new THREE.MeshBasicMaterial({ color: 0xffffff, map: createArchetypeTexture(archetype) ?? undefined, transparent: true, alphaTest: 0.05, opacity: 0.96 }),
        MAX_AGENTS
      );
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      scene.add(mesh);
      pickIds.set(mesh.uuid, []);
      return [archetype, mesh];
    })
  ) as unknown as Record<VisualArchetype, THREE.InstancedMesh>;

  const glowMesh = new THREE.InstancedMesh(
    glowGeometry,
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false }),
    MAX_GLOWS
  );
  glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  glowMesh.count = 0;
  scene.add(glowMesh);

  const voteForMesh = new THREE.InstancedMesh(
    voteGeometry,
    new THREE.MeshBasicMaterial({ color: VOTE_FOR, transparent: true, opacity: 0.95, depthWrite: false }),
    MAX_VOTES
  );
  voteForMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  voteForMesh.count = 0;
  scene.add(voteForMesh);

  const voteAgainstMesh = new THREE.InstancedMesh(
    voteGeometry,
    new THREE.MeshBasicMaterial({ color: VOTE_AGAINST, transparent: true, opacity: 0.95, depthWrite: false }),
    MAX_VOTES
  );
  voteAgainstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  voteAgainstMesh.count = 0;
  scene.add(voteAgainstMesh);

  const eventMesh = new THREE.InstancedMesh(
    eventGeometry,
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }),
    MAX_EVENT_PARTICLES
  );
  eventMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  eventMesh.count = 0;
  scene.add(eventMesh);

  const selectionRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(15.5, 18.8, 32),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.92, depthWrite: false })
  );
  selectionRingMesh.visible = false;
  scene.add(selectionRingMesh);

  const delegationPositions = new Float32Array(MAX_DELEGATION_SEGMENTS * 2 * 3);
  const delegationGeometry = new THREE.BufferGeometry();
  delegationGeometry.setAttribute('position', new THREE.BufferAttribute(delegationPositions, 3).setUsage(THREE.DynamicDrawUsage));
  delegationGeometry.setDrawRange(0, 0);
  const delegationLines = new THREE.LineSegments(
    delegationGeometry,
    new THREE.LineBasicMaterial({ color: 0xe8c050, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending })
  );
  scene.add(delegationLines);

  const stormPositions = new Float32Array(MAX_STORM_SEGMENTS * 2 * 3);
  const stormGeometry = new THREE.BufferGeometry();
  stormGeometry.setAttribute('position', new THREE.BufferAttribute(stormPositions, 3).setUsage(THREE.DynamicDrawUsage));
  stormGeometry.setDrawRange(0, 0);
  const stormLines = new THREE.LineSegments(
    stormGeometry,
    new THREE.LineBasicMaterial({ color: 0x20d8c0, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending })
  );
  scene.add(stormLines);

  return {
    renderer,
    scene,
    camera,
    raycaster: new THREE.Raycaster(),
    pointer: new THREE.Vector2(),
    agentMeshes,
    glowMesh,
    voteForMesh,
    voteAgainstMesh,
    eventMesh,
    selectionRingMesh,
    delegationLines,
    stormLines,
    delegationPositions,
    stormPositions,
    pickIds,
    lastWidth: 0,
    lastHeight: 0,
  };
}

function renderRuntime(runtime: ThreeRuntime, draw: VisualSceneDraw, quality: VisualQuality, zoom: number, pan: { x: number; y: number }) {
  const canvas = runtime.renderer.domElement;
  const parent = canvas.parentElement;
  if (!parent) return { bufferUpdateMs: 0, renderMs: 0 };
  // Use layout clientWidth/clientHeight (unscaled by CSS transform) capped safely to prevent GPU OOM at high zoom
  const rawW = parent.clientWidth || parent.getBoundingClientRect().width;
  const rawH = parent.clientHeight || parent.getBoundingClientRect().height;
  const width = Math.min(2048, Math.max(1, Math.round(rawW)));
  const height = Math.min(2048, Math.max(1, Math.round(rawH)));
  if (width <= 0 || height <= 0) return { bufferUpdateMs: 0, renderMs: 0 };
  if (runtime.lastWidth !== width || runtime.lastHeight !== height) {
    resizeRuntime(runtime, width, height);
  }
  runtime.renderer.info.reset();
  const updateStart = performance.now();
  updateScene(runtime, draw, quality);
  const bufferUpdateMs = performance.now() - updateStart;
  const renderStart = performance.now();
  const baseScale = Math.min(width / VIEWBOX.width, height / VIEWBOX.height);
  runtime.camera.zoom = Math.max(0.5, zoom);
  runtime.camera.position.set(-pan.x / Math.max(0.001, baseScale * zoom), pan.y / Math.max(0.001, baseScale * zoom), 1000);
  runtime.camera.updateProjectionMatrix();
  runtime.renderer.render(runtime.scene, runtime.camera);
  return {
    bufferUpdateMs,
    renderMs: performance.now() - renderStart,
  };
}

function resizeRuntime(runtime: ThreeRuntime, width: number, height: number) {
  runtime.lastWidth = width;
  runtime.lastHeight = height;
  runtime.renderer.setSize(width, height, false);
  const scale = Math.min(width / VIEWBOX.width, height / VIEWBOX.height);
  const worldWidth = width / scale;
  const worldHeight = height / scale;
  runtime.camera.left = -worldWidth / 2;
  runtime.camera.right = worldWidth / 2;
  runtime.camera.top = worldHeight / 2;
  runtime.camera.bottom = -worldHeight / 2;
  runtime.camera.updateProjectionMatrix();
}

function updateScene(runtime: ThreeRuntime, draw: VisualSceneDraw, quality: VisualQuality) {
  const grouped: Record<VisualArchetype, VisualAgentDraw[]> = {
    governance: [],
    treasury: [],
    craft: [],
    council: [],
    passive: [],
  };
  for (const agent of draw.agents.slice(0, MAX_AGENTS)) grouped[agent.archetype].push(agent);

  for (const archetype of Object.keys(runtime.agentMeshes) as VisualArchetype[]) {
    const mesh = runtime.agentMeshes[archetype];
    const ids: string[] = [];
    const agents = grouped[archetype].slice(0, MAX_AGENTS);
    mesh.count = agents.length;
    agents.forEach((agent, index) => {
      ids[index] = agent.id;
      const voteColor = agent.lastVote === true ? VOTE_FOR : agent.lastVote === false ? VOTE_AGAINST : ARCHETYPE_COLORS[agent.archetype];
      const scale = agent.simplified ? 0.72 : agent.highlighted ? 1.35 : 1;
      const bob = (agent.inCeremony || agent.isShelving ? Math.sin(draw.step * 0.8 + agent.idx) * 2 : Math.sin(draw.step * 0.05 + agent.idx) * 0.6);
      tempMatrix.compose(
        tempVector.set(agent.x, -agent.y - bob, zFor(agent)),
        tempQuaternion,
        tempScale.set(scale, scale, 1)
      );
      mesh.setMatrixAt(index, tempMatrix);
      mesh.setColorAt(index, tempColor.setHex(voteColor));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    runtime.pickIds.set(mesh.uuid, ids);
  }

  let glowCount = 0;
  let selectedAgent: VisualAgentDraw | null = null;
  for (const agent of draw.agents) {
    if (agent.highlighted) selectedAgent = agent;
    if (glowCount >= MAX_GLOWS) continue;
    if (!agent.highlighted && !agent.recentVote && !agent.inCeremony && !agent.isAttacker && agent.influenceRank === 0) continue;
    const size = agent.highlighted
      ? 1.9
      : agent.isAttacker
        ? 1.65 + Math.sin(draw.step * 0.6 + agent.idx) * 0.15
        : agent.inCeremony
          ? 1.5
          : 1 + agent.influenceRank * 0.12;
    tempMatrix.compose(
      tempVector.set(agent.x, -agent.y, -0.2),
      tempQuaternion,
      tempScale.set(size, size, 1)
    );
    runtime.glowMesh.setMatrixAt(glowCount, tempMatrix);
    const glowHex = agent.isAttacker
      ? ATTACKER_RED
      : agent.highlighted || agent.inCeremony
        ? GOLD
        : ARCHETYPE_COLORS[agent.archetype];
    runtime.glowMesh.setColorAt(glowCount, tempColor.setHex(glowHex));
    glowCount += 1;
  }
  runtime.glowMesh.count = glowCount;
  runtime.glowMesh.instanceMatrix.needsUpdate = true;
  if (runtime.glowMesh.instanceColor) runtime.glowMesh.instanceColor.needsUpdate = true;

  if (selectedAgent) {
    runtime.selectionRingMesh.visible = true;
    runtime.selectionRingMesh.position.set(selectedAgent.x, -selectedAgent.y, 3.2);
    const pulse = 1 + Math.sin(draw.step * 0.35) * 0.08;
    runtime.selectionRingMesh.scale.set(pulse, pulse, 1);
  } else {
    runtime.selectionRingMesh.visible = false;
  }

  let forCount = 0;
  let againstCount = 0;
  for (const agent of draw.agents) {
    if (agent.lastVote === null) continue;
    const target = agent.lastVote ? runtime.voteForMesh : runtime.voteAgainstMesh;
    const index = agent.lastVote ? forCount++ : againstCount++;
    if (index >= MAX_VOTES) continue;
    const agentScale = agent.simplified ? 0.72 : agent.highlighted ? 1.35 : 1;
    tempMatrix.compose(
      tempVector.set(agent.x + 14 * agentScale, -agent.y - 10 * agentScale, 1.8),
      tempQuaternion,
      tempScale.set(agent.highlighted ? 1.2 : 0.95, agent.highlighted ? 1.2 : 0.95, 1)
    );
    target.setMatrixAt(index, tempMatrix);
  }
  runtime.voteForMesh.count = Math.min(forCount, MAX_VOTES);
  runtime.voteAgainstMesh.count = Math.min(againstCount, MAX_VOTES);
  runtime.voteForMesh.instanceMatrix.needsUpdate = true;
  runtime.voteAgainstMesh.instanceMatrix.needsUpdate = true;

  let eventCount = 0;
  if (quality !== 'low') {
    for (const event of draw.events) {
      if (eventCount >= MAX_EVENT_PARTICLES) break;
      const pulse = 1.1 + ((draw.step + eventCount) % 12) * 0.06;
      tempMatrix.compose(
        tempVector.set(event.x, -event.y, 0.6),
        tempQuaternion,
        tempScale.set(pulse, pulse, 1)
      );
      runtime.eventMesh.setMatrixAt(eventCount, tempMatrix);
      runtime.eventMesh.setColorAt(eventCount, tempColor.set(event.color));
      eventCount += 1;
    }
  }
  runtime.eventMesh.count = eventCount;
  runtime.eventMesh.instanceMatrix.needsUpdate = true;
  if (runtime.eventMesh.instanceColor) runtime.eventMesh.instanceColor.needsUpdate = true;

  updateDelegationLines(runtime, draw, quality);
  updateStormLines(runtime, draw, quality);
}

function updateDelegationLines(runtime: ThreeRuntime, draw: VisualSceneDraw, quality: VisualQuality) {
  const lines = runtime.delegationLines;
  if (quality === 'low') {
    lines.visible = false;
    lines.geometry.setDrawRange(0, 0);
    return;
  }
  lines.visible = draw.delegations.length > 0;
  const limit = Math.min(draw.delegations.length, MAX_DELEGATION_SEGMENTS);
  for (let i = 0; i < limit; i++) {
    const edge = draw.delegations[i];
    const offset = i * 6;
    runtime.delegationPositions[offset] = edge.sx;
    runtime.delegationPositions[offset + 1] = -edge.sy;
    runtime.delegationPositions[offset + 2] = 0.2;
    runtime.delegationPositions[offset + 3] = edge.tx;
    runtime.delegationPositions[offset + 4] = -edge.ty;
    runtime.delegationPositions[offset + 5] = 0.2;
  }
  lines.geometry.setDrawRange(0, limit * 2);
  const attribute = lines.geometry.getAttribute('position') as THREE.BufferAttribute;
  attribute.needsUpdate = true;
  const material = lines.material as THREE.LineBasicMaterial;
  material.opacity = quality === 'medium' ? 0.32 : 0.48;
}

function updateStormLines(runtime: ThreeRuntime, draw: VisualSceneDraw, quality: VisualQuality) {
  const lines = runtime.stormLines;
  if (!draw.blackSwanActive) {
    lines.visible = false;
    lines.geometry.setDrawRange(0, 0);
    return;
  }
  lines.visible = true;
  const count = Math.min(MAX_STORM_SEGMENTS, quality === 'low' ? 12 : quality === 'medium' ? 24 : 42);
  for (let i = 0; i < count; i++) {
    const x = ((i * 79 + draw.step * 17) % 1100) - 550;
    const y = ((i * 53 + draw.step * 31) % 760) - 340;
    const offset = i * 6;
    runtime.stormPositions[offset] = x;
    runtime.stormPositions[offset + 1] = -y;
    runtime.stormPositions[offset + 2] = 0.1;
    runtime.stormPositions[offset + 3] = x - 5;
    runtime.stormPositions[offset + 4] = -(y + 22);
    runtime.stormPositions[offset + 5] = 0.1;
  }
  lines.geometry.setDrawRange(0, count * 2);
  const attribute = lines.geometry.getAttribute('position') as THREE.BufferAttribute;
  attribute.needsUpdate = true;
}

function disposeRuntime(runtime: ThreeRuntime) {
  for (const mesh of Object.values(runtime.agentMeshes)) {
    mesh.geometry.dispose();
    disposeMaterial(mesh.material);
  }
  runtime.glowMesh.geometry.dispose();
  disposeMaterial(runtime.glowMesh.material);
  runtime.voteForMesh.geometry.dispose();
  runtime.voteAgainstMesh.geometry.dispose();
  disposeMaterial(runtime.voteForMesh.material);
  disposeMaterial(runtime.voteAgainstMesh.material);
  runtime.eventMesh.geometry.dispose();
  disposeMaterial(runtime.eventMesh.material);
  runtime.selectionRingMesh.geometry.dispose();
  disposeMaterial(runtime.selectionRingMesh.material);
  runtime.delegationLines.geometry.dispose();
  runtime.stormLines.geometry.dispose();
  disposeMaterial(runtime.delegationLines.material);
  disposeMaterial(runtime.stormLines.material);
  runtime.renderer.dispose();
  runtime.renderer.domElement.remove();
  if (typeof window !== 'undefined') {
    const diagnostics = ensureRendererDiagnostics();
    diagnostics.disposed += 1;
    diagnostics.active = Math.max(0, diagnostics.active - 1);
    diagnostics.lifecycle = [...diagnostics.lifecycle, { event: 'dispose' as const, active: diagnostics.active, at: performance.now() }].slice(-24);
  }
}

function disposeMaterial(material: THREE.Material | THREE.Material[]) {
  const disposeOne = (m: THREE.Material) => {
    const basic = m as THREE.MeshBasicMaterial;
    if (basic.map) basic.map.dispose();
    m.dispose();
  };
  if (Array.isArray(material)) material.forEach(disposeOne);
  else disposeOne(material);
}

function ensureRendererDiagnostics() {
  window.__daoRendererDiagnostics ??= {
    created: 0,
    disposed: 0,
    active: 0,
    renderer: 'three',
    lastStats: null,
    lifecycle: [],
  };
  return window.__daoRendererDiagnostics;
}

function zFor(agent: VisualAgentDraw) {
  if (agent.highlighted) return 3;
  if (agent.recentVote || agent.inCeremony) return 2;
  return agent.simplified ? 0.8 : 1.2;
}

const tempMatrix = new THREE.Matrix4();
const tempVector = new THREE.Vector3();
const tempQuaternion = new THREE.Quaternion();
const tempScale = new THREE.Vector3();
const tempColor = new THREE.Color();
