'use client';

import { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { useActiveSnapshot } from '@/lib/browser/useActiveSnapshot';
import { TYPE_COLOR_MAP, getDisplayName } from '../agent-taxonomy';
import { compactNumber } from '@/lib/ui/format';

interface Node {
  id: string;
  type: string;
  tokens: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Edge {
  from: string;
  to: string;
}

const WIDTH = 300;
const HEIGHT = 200;
const NODE_RADIUS_MIN = 4;
const NODE_RADIUS_MAX = 12;

export function DelegationGraph() {
  const snapshot = useActiveSnapshot();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<Node[]>([]);
  const animRef = useRef<number>(0);
  const [hoveredNode, setHoveredNode] = useState<{
    id: string;
    type: string;
    tokens: number;
    inDegree: number;
  } | null>(null);
  const hoveredIdRef = useRef<string | null>(null);

  const inDegreeMap = useMemo(() => {
    const counts = new Map<string, number>();
    if (!snapshot) return counts;
    for (const a of snapshot.agents) {
      if (a.delegateTo) {
        counts.set(a.delegateTo, (counts.get(a.delegateTo) ?? 0) + 1);
      }
    }
    return counts;
  }, [snapshot]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * WIDTH;
      const my = ((e.clientY - rect.top) / Math.max(1, rect.height)) * HEIGHT;
      let hit: Node | null = null;
      let bestDistSq = 18 * 18;
      for (const n of nodesRef.current) {
        const dx = n.x - mx;
        const dy = n.y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestDistSq) {
          bestDistSq = d2;
          hit = n;
        }
      }
      hoveredIdRef.current = hit?.id ?? null;
      setHoveredNode(
        hit
          ? {
              id: hit.id,
              type: hit.type,
              tokens: hit.tokens,
              inDegree: inDegreeMap.get(hit.id) ?? 0,
            }
          : null
      );
    },
    [inDegreeMap]
  );

  const handleMouseLeave = useCallback(() => {
    hoveredIdRef.current = null;
    setHoveredNode(null);
  }, []);

  const { nodes, edges, maxTokens } = useMemo(() => {
    if (!snapshot) return { nodes: [] as Node[], edges: [] as Edge[], maxTokens: 1 };

    const edgeList: Edge[] = [];
    const involvedIds = new Set<string>();

    for (const agent of snapshot.agents) {
      if (agent.delegateTo) {
        edgeList.push({ from: agent.id, to: agent.delegateTo });
        involvedIds.add(agent.id);
        involvedIds.add(agent.delegateTo);
      }
    }

    const nodeList: Node[] = [];
    let max = 1;
    let idx = 0;
    for (const agent of snapshot.agents) {
      if (involvedIds.has(agent.id)) {
        // Deterministic golden-angle initial placement
        const angle = idx * 2.39996;
        const radius = Math.min(WIDTH, HEIGHT) * 0.32 * Math.sqrt((idx + 1) / Math.max(1, involvedIds.size));
        nodeList.push({
          id: agent.id,
          type: agent.type,
          tokens: agent.tokens,
          x: WIDTH / 2 + Math.cos(angle) * radius,
          y: HEIGHT / 2 + Math.sin(angle) * radius,
          vx: 0,
          vy: 0,
        });
        max = Math.max(max, agent.tokens);
        idx++;
      }
    }

    return { nodes: nodeList, edges: edgeList, maxTokens: max };
  }, [snapshot]);

  useEffect(() => {
    if (nodes.length > 0) {
      const existing = new Map(nodesRef.current.map(n => [n.id, n]));
      nodesRef.current = nodes.map(n => {
        const prev = existing.get(n.id);
        return prev ? { ...n, x: prev.x, y: prev.y, vx: prev.vx, vy: prev.vy } : n;
      });
    } else {
      nodesRef.current = [];
    }
  }, [nodes]);

  // Force-directed layout animation with DPR scaling and energy convergence cutoff
  useEffect(() => {
    if (nodes.length === 0) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const nodeMap = new Map<string, Node>();
    let iteration = 0;
    const MAX_ITERATIONS = 140;

    function tick() {
      const ns = nodesRef.current;
      nodeMap.clear();
      for (const n of ns) nodeMap.set(n.id, n);

      for (let i = 0; i < ns.length; i++) {
        for (let j = i + 1; j < ns.length; j++) {
          const dx = ns[j].x - ns[i].x;
          const dy = ns[j].y - ns[i].y;
          const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
          const force = 800 / (dist * dist);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          ns[i].vx -= fx;
          ns[i].vy -= fy;
          ns[j].vx += fx;
          ns[j].vy += fy;
        }
      }

      for (const edge of edges) {
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
        const force = (dist - 60) * 0.01;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      const cx = WIDTH / 2;
      const cy = HEIGHT / 2;
      let totalEnergy = 0;
      for (const n of ns) {
        n.vx += (cx - n.x) * 0.002;
        n.vy += (cy - n.y) * 0.002;
        n.vx *= 0.85;
        n.vy *= 0.85;
        n.x = Math.max(15, Math.min(WIDTH - 15, n.x + n.vx));
        n.y = Math.max(15, Math.min(HEIGHT - 15, n.y + n.vy));
        totalEnergy += Math.abs(n.vx) + Math.abs(n.vy);
      }

      if (!ctx) return;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);

      ctx.lineWidth = 1;
      for (const edge of edges) {
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) continue;
        ctx.strokeStyle = 'rgba(232, 192, 80, 0.38)';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const r = NODE_RADIUS_MIN + (b.tokens / maxTokens) * (NODE_RADIUS_MAX - NODE_RADIUS_MIN);
        const tipX = b.x - Math.cos(angle) * r;
        const tipY = b.y - Math.sin(angle) * r;
        ctx.fillStyle = 'rgba(232, 192, 80, 0.65)';
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - 6 * Math.cos(angle - 0.4), tipY - 6 * Math.sin(angle - 0.4));
        ctx.lineTo(tipX - 6 * Math.cos(angle + 0.4), tipY - 6 * Math.sin(angle + 0.4));
        ctx.fill();
      }

      for (const n of ns) {
        const r = NODE_RADIUS_MIN + (n.tokens / maxTokens) * (NODE_RADIUS_MAX - NODE_RADIUS_MIN);
        ctx.fillStyle = TYPE_COLOR_MAP[n.type] ?? '#888';
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      iteration++;
      // Stop RAF loop once force layout settles
      if (iteration < MAX_ITERATIONS && (iteration < 25 || totalEnergy > 0.08)) {
        animRef.current = requestAnimationFrame(tick);
      }
    }

    animRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animRef.current);
  }, [nodes, edges, maxTokens]);

  if (!snapshot) return null;

  return (
    <div className="px-4 pb-3">
      {edges.length === 0 ? (
        <div className="text-xs text-[var(--sim-text-dim)] text-center py-4">
          No active delegations
        </div>
      ) : (
        <div className="relative border border-[var(--sim-border)] rounded bg-[var(--sim-surface)]">
          <canvas
            ref={canvasRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            style={{ width: WIDTH, height: HEIGHT }}
            className="cursor-crosshair"
          />
          {hoveredNode && (
            <div className="pointer-events-none absolute left-2 top-2 rounded border border-[var(--sim-border)] bg-[var(--sim-bg)]/95 px-2 py-1 text-[10px] shadow">
              <div className="font-semibold text-[var(--sim-text)]">
                {getDisplayName(hoveredNode.type)} <span className="font-mono text-[var(--sim-text-dim)]">#{hoveredNode.id.slice(0, 8)}</span>
              </div>
              <div className="font-mono text-[var(--sim-text-muted)]">
                {compactNumber(hoveredNode.tokens)} tok · {hoveredNode.inDegree} delegator{hoveredNode.inDegree === 1 ? '' : 's'}
              </div>
            </div>
          )}
          <div className="text-[9px] text-[var(--sim-text-dim)] text-center py-1">
            {edges.length} delegation{edges.length === 1 ? '' : 's'} · {nodes.length} participants
          </div>
        </div>
      )}
    </div>
  );
}
