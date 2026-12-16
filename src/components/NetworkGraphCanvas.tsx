import { useEffect, useMemo, useRef, useState } from 'react';
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import { Maximize2, RotateCcw, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  ExposureGraphData,
  GraphLink,
  GraphNode,
  SectorFactor,
} from '../types/exposure';

interface SimNode extends GraphNode, SimulationNodeDatum {
  x: number;
  y: number;
  fx?: number | null;
  fy?: number | null;
}

interface SimLink extends SimulationLinkDatum<SimNode> {
  id: string;
  kind: GraphLink['kind'];
  direction?: 'long' | 'short';
  weight: number;
  label: string;
}

interface NetworkGraphCanvasProps {
  graph: ExposureGraphData;
  sectors: SectorFactor[];
  selectedNodeId?: string | null;
  onSelectNode: (node: GraphNode) => void;
  heightClass?: string;
  sectorFilter: string;
  assetFilter: string;
  traderFilter: string;
  directionFilter?: 'all' | 'long' | 'short';
  onSectorFilterChange?: (val: string) => void;
  onAssetFilterChange?: (val: string) => void;
  onTraderFilterChange?: (val: string) => void;
  onDirectionFilterChange?: (val: 'all' | 'long' | 'short') => void;
  showInlineFilters?: boolean;
}

export function NetworkGraphCanvas({
  graph,
  sectors,
  selectedNodeId,
  onSelectNode,
  heightClass = 'h-[460px]',
  sectorFilter,
  assetFilter,
  traderFilter,
  directionFilter = 'all',
  onSectorFilterChange,
  onAssetFilterChange,
  onTraderFilterChange,
  onDirectionFilterChange,
  showInlineFilters = true,
}: NetworkGraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 880, height: 460 });
  const [simNodes, setSimNodes] = useState<SimNode[]>([]);
  const [simLinks, setSimLinks] = useState<SimLink[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [mobileMode, setMobileMode] = useState<'graph' | 'clusters'>('graph');

  // Preserve node coordinates & highlight newly arrived relationships across live refreshes
  const nodePositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const prevIdsRef = useRef<{ nodes: Set<string>; links: Set<string>; initialized: boolean }>({
    nodes: new Set(),
    links: new Set(),
    initialized: false,
  });
  const [newHighlights, setNewHighlights] = useState<{
    nodes: Set<string>;
    links: Set<string>;
  }>({ nodes: new Set(), links: new Set() });

  const dragRef = useRef<{
    type: 'node' | 'pan';
    nodeId?: string;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);
  const simRef = useRef<ReturnType<typeof forceSimulation<SimNode>> | null>(null);

  // Measure container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = Math.max(320, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Track meaningful graph additions without resetting on refresh
  useEffect(() => {
    const currentNodeSet = new Set(graph.nodes.map((n) => n.id));
    const currentLinkSet = new Set(graph.links.map((l) => l.id));

    if (prevIdsRef.current.initialized && graph.nodes.length > 0) {
      const addedNodes = new Set<string>();
      const addedLinks = new Set<string>();

      for (const id of currentNodeSet) {
        if (!prevIdsRef.current.nodes.has(id)) addedNodes.add(id);
      }
      for (const id of currentLinkSet) {
        if (!prevIdsRef.current.links.has(id)) addedLinks.add(id);
      }

      if (addedNodes.size > 0 || addedLinks.size > 0) {
        setNewHighlights({ nodes: addedNodes, links: addedLinks });
        const timer = setTimeout(() => {
          setNewHighlights({ nodes: new Set(), links: new Set() });
        }, 6500);
        prevIdsRef.current = { nodes: currentNodeSet, links: currentLinkSet, initialized: true };
        return () => clearTimeout(timer);
      }
    }

    prevIdsRef.current = {
      nodes: currentNodeSet,
      links: currentLinkSet,
      initialized: graph.nodes.length > 0,
    };
  }, [graph]);

  // Filter nodes and links cleanly
  const filteredGraph = useMemo(() => {
    let links = graph.links;

    if (directionFilter !== 'all') {
      links = links.filter(
        (l) => l.kind !== 'position' || l.direction === directionFilter,
      );
    }
    if (sectorFilter !== 'all') {
      const sectorAssetIds = new Set(
        graph.nodes
          .filter((n) => n.kind === 'asset' && n.sectorId === sectorFilter)
          .map((n) => n.id),
      );
      links = links.filter((l) => {
        if (l.kind === 'position') return sectorAssetIds.has(l.target);
        return l.target === sectorFilter || sectorAssetIds.has(l.source);
      });
    }
    if (assetFilter !== 'all') {
      links = links.filter((l) => l.source === assetFilter || l.target === assetFilter);
    }
    if (traderFilter !== 'all') {
      const traderAssets = new Set(
        links
          .filter((l) => l.kind === 'position' && l.source === traderFilter)
          .map((l) => l.target),
      );
      links = links.filter(
        (l) =>
          (l.kind === 'position' && l.source === traderFilter) ||
          (l.kind !== 'position' && traderAssets.has(l.source)),
      );
    }

    const activeIds = new Set<string>();
    for (const l of links) {
      activeIds.add(l.source);
      activeIds.add(l.target);
    }

    const nodes = graph.nodes.filter((n) => activeIds.has(n.id));
    return { nodes, links };
  }, [graph, sectorFilter, assetFilter, traderFilter, directionFilter]);

  function getNodeRadius(node: GraphNode): number {
    if (node.kind === 'sector') return Math.min(30, 18 + node.magnitude * 0.7);
    if (node.kind === 'asset') return Math.min(24, 13 + node.magnitude * 0.85);
    return Math.min(16, 8 + node.magnitude * 0.9);
  }

  // Run force simulation preserving existing node positions across live updates
  useEffect(() => {
    const w = size.width;
    const h = size.height;
    let preservedCount = 0;

    const nodesCopy: SimNode[] = filteredGraph.nodes.map((n, i) => {
      const prev = nodePositionsRef.current.get(n.id);
      if (prev) {
        preservedCount++;
        return { ...n, x: prev.x, y: prev.y };
      }
      const angle = (i / Math.max(filteredGraph.nodes.length, 1)) * Math.PI * 2;
      const radius = n.kind === 'sector' ? 80 : n.kind === 'asset' ? 140 : 210;
      return {
        ...n,
        x: w / 2 + Math.cos(angle) * radius,
        y: h / 2 + Math.sin(angle) * radius,
      };
    });

    const nodeSet = new Set(nodesCopy.map((n) => n.id));
    const linksCopy: SimLink[] = filteredGraph.links
      .filter((l) => nodeSet.has(l.source) && nodeSet.has(l.target))
      .map((l) => ({
        id: l.id,
        source: l.source,
        target: l.target,
        kind: l.kind,
        direction: l.direction,
        weight: l.weight,
        label: l.label,
      }));

    const sim = forceSimulation<SimNode>(nodesCopy)
      .force(
        'link',
        forceLink<SimNode, SimLink>(linksCopy)
          .id((d) => d.id)
          .distance((d) => (d.kind === 'position' ? 92 : 76))
          .strength((d) => (d.kind === 'sector_membership' ? 0.65 : 0.4)),
      )
      .force(
        'charge',
        forceManyBody<SimNode>().strength((d) =>
          d.kind === 'sector' ? -420 : d.kind === 'asset' ? -300 : -170,
        ),
      )
      .force('center', forceCenter(w / 2, h / 2))
      .force(
        'collide',
        forceCollide<SimNode>().radius((d) => getNodeRadius(d) + 14),
      );

    // Gentle re-settling when updating an already laid-out graph
    if (preservedCount > 0 && preservedCount === nodesCopy.length) {
      sim.alpha(0.18);
    } else if (preservedCount > 0) {
      sim.alpha(0.35);
    }

    simRef.current = sim;

    sim.on('tick', () => {
      for (const n of nodesCopy) {
        nodePositionsRef.current.set(n.id, { x: n.x, y: n.y });
      }
      setSimNodes([...nodesCopy]);
      setSimLinks([...linksCopy]);
    });

    return () => {
      sim.stop();
    };
  }, [filteredGraph, size.width, size.height]);

  const focusNodeId = hoveredId ?? selectedNodeId ?? null;

  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!focusNodeId) return set;
    set.add(focusNodeId);
    for (const l of simLinks) {
      const s = typeof l.source === 'object' && l.source !== null ? l.source.id : String(l.source);
      const t = typeof l.target === 'object' && l.target !== null ? l.target.id : String(l.target);
      if (s === focusNodeId) set.add(t);
      if (t === focusNodeId) set.add(s);
    }
    return set;
  }, [focusNodeId, simLinks]);

  const hoveredNode = useMemo(
    () => simNodes.find((n) => n.id === hoveredId) ?? null,
    [simNodes, hoveredId],
  );

  const assetOptions = useMemo(
    () => graph.nodes.filter((n) => n.kind === 'asset').sort((a, b) => a.label.localeCompare(b.label)),
    [graph.nodes],
  );
  const traderOptions = useMemo(
    () => graph.nodes.filter((n) => n.kind === 'trader').sort((a, b) => a.label.localeCompare(b.label)),
    [graph.nodes],
  );

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;

    if (drag.type === 'pan') {
      setPan({ x: drag.origPanX + dx, y: drag.origPanY + dy });
    } else if (drag.type === 'node' && drag.nodeId) {
      const target = simNodes.find((n) => n.id === drag.nodeId);
      if (target) {
        target.fx = target.x + dx / zoom;
        target.fy = target.y + dy / zoom;
        drag.startX = e.clientX;
        drag.startY = e.clientY;
        simRef.current?.alpha(0.2).restart();
      }
    }
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    if (drag?.type === 'node' && drag.nodeId) {
      const target = simNodes.find((n) => n.id === drag.nodeId);
      if (target) {
        target.fx = null;
        target.fy = null;
      }
      if (!drag.moved && target) {
        onSelectNode(target);
      }
    }
    dragRef.current = null;
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const newChangeCount = newHighlights.nodes.size + newHighlights.links.size;

  return (
    <div className="space-y-3">
      {/* Filter & Legend Controls */}
      {showInlineFilters && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {onSectorFilterChange && (
              <select
                aria-label="Filter by sector"
                value={sectorFilter}
                onChange={(e) => onSectorFilterChange(e.target.value)}
                className="h-8 px-2.5 rounded-[8px] bg-[#0D131B] border border-white/[0.08] text-xs text-[#F0F4F8] focus:outline-none focus:border-[#65E6B2]"
              >
                <option value="all">All Sectors & Factors</option>
                {sectors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sector}
                  </option>
                ))}
              </select>
            )}

            {onAssetFilterChange && (
              <select
                aria-label="Filter by asset"
                value={assetFilter}
                onChange={(e) => onAssetFilterChange(e.target.value)}
                className="h-8 px-2.5 rounded-[8px] bg-[#0D131B] border border-white/[0.08] text-xs text-[#F0F4F8] focus:outline-none focus:border-[#65E6B2]"
              >
                <option value="all">All Assets</option>
                {assetOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label} — {a.sublabel}
                  </option>
                ))}
              </select>
            )}

            {onTraderFilterChange && (
              <select
                aria-label="Filter by trader"
                value={traderFilter}
                onChange={(e) => onTraderFilterChange(e.target.value)}
                className="h-8 px-2.5 rounded-[8px] bg-[#0D131B] border border-white/[0.08] text-xs text-[#F0F4F8] focus:outline-none focus:border-[#65E6B2]"
              >
                <option value="all">All Tracked Traders</option>
                {traderOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            )}

            {onDirectionFilterChange && (
              <div className="flex items-center p-0.5 rounded-[8px] bg-[#0D131B] border border-white/[0.08]">
                {(['all', 'long', 'short'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => onDirectionFilterChange(dir)}
                    className={`px-2.5 py-1 rounded-[6px] text-xs font-medium capitalize transition-colors ${
                      directionFilter === dir
                        ? 'bg-[#17222E] text-[#F0F4F8]'
                        : 'text-[#8996A5] hover:text-[#F0F4F8]'
                    }`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[#8996A5]">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#65B8FF]" />
              Sector Factor
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#F0F4F8]" />
              Asset
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-[#65E6B2]" />
              Long / Trader
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-[#F16D79]" />
              Short
            </span>
          </div>
        </div>
      )}

      {/* Mobile View Switcher */}
      <div className="flex sm:hidden items-center justify-between gap-2">
        <div className="flex items-center p-0.5 rounded-[8px] bg-[#0D131B] border border-white/[0.08] w-full">
          <button
            type="button"
            onClick={() => setMobileMode('graph')}
            className={`flex-1 py-1.5 rounded-[6px] text-xs font-medium ${
              mobileMode === 'graph' ? 'bg-[#17222E] text-[#F0F4F8]' : 'text-[#8996A5]'
            }`}
          >
            Interactive Graph
          </button>
          <button
            type="button"
            onClick={() => setMobileMode('clusters')}
            className={`flex-1 py-1.5 rounded-[6px] text-xs font-medium ${
              mobileMode === 'clusters' ? 'bg-[#17222E] text-[#F0F4F8]' : 'text-[#8996A5]'
            }`}
          >
            Factor Clusters
          </button>
        </div>
      </div>

      {/* Mobile Accessible Cluster List Alternative */}
      {mobileMode === 'clusters' && (
        <div className="sm:hidden space-y-2.5">
          {graph.sharedClusters.length === 0 ? (
            <div className="rounded-[12px] bg-[#0D131B] border border-white/[0.07] p-4 text-xs text-[#8996A5]">
              No shared factor clusters detected in current data.
            </div>
          ) : (
            graph.sharedClusters.map((cluster) => (
              <div
                key={cluster.factorId}
                className="rounded-[12px] bg-[#0D131B] border border-white/[0.07] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#F0F4F8]">
                    {cluster.factorName}
                  </span>
                  <span className="font-mono text-xs text-[#65B8FF]">
                    {cluster.directionalAgreementPct}% {cluster.netDirection}
                  </span>
                </div>
                <p className="text-xs text-[#8996A5] leading-relaxed">{cluster.explanation}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {cluster.assets.map((sym) => {
                    const assetNode = graph.nodes.find((n) => n.kind === 'asset' && n.label === sym);
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => assetNode && onSelectNode(assetNode)}
                        className="px-2 py-1 rounded bg-[#17222E] font-mono text-xs text-[#F0F4F8]"
                      >
                        {sym}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Main Interactive SVG Canvas */}
      <div
        ref={containerRef}
        className={`${
          mobileMode === 'clusters' ? 'hidden sm:block' : 'block'
        } relative w-full ${heightClass} rounded-[14px] bg-[#090D12] border border-white/[0.07] overflow-hidden select-none`}
      >
        {filteredGraph.nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#8996A5]">
            {graph.nodes.length === 0
              ? 'No active positions available to render exposure network.'
              : 'No positions match the current asset, trader, sector, or direction filters.'}
          </div>
        ) : (
          <svg
            width={size.width}
            height={size.height}
            className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
            onPointerDown={(e) => {
              if ((e.target as Element).tagName === 'svg') {
                dragRef.current = {
                  type: 'pan',
                  startX: e.clientX,
                  startY: e.clientY,
                  origPanX: pan.x,
                  origPanY: pan.y,
                  moved: false,
                };
              }
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY > 0 ? -0.08 : 0.08;
              setZoom((z) => Math.max(0.55, Math.min(2.2, Number((z + delta).toFixed(2)))));
            }}
          >
            <defs>
              <pattern
                id="exposure-grid"
                width="32"
                height="32"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 32 0 L 0 0 0 32"
                  fill="none"
                  stroke="rgba(255,255,255,0.025)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            <rect width={size.width} height={size.height} fill="url(#exposure-grid)" />

            <g
              transform={`translate(${pan.x + (size.width * (1 - zoom)) / 2}, ${
                pan.y + (size.height * (1 - zoom)) / 2
              }) scale(${zoom})`}
            >
              {/* Links */}
              {simLinks.map((link) => {
                const s = link.source as SimNode;
                const t = link.target as SimNode;
                if (s.x === undefined || t.x === undefined) return null;

                const isNewLink = newHighlights.links.has(link.id);
                const isHighlighted =
                  !focusNodeId ||
                  (connectedIds.has(s.id) &&
                    connectedIds.has(t.id) &&
                    (s.id === focusNodeId || t.id === focusNodeId));

                let stroke = 'rgba(101, 184, 255, 0.25)';
                if (isNewLink) {
                  stroke = '#65E6B2';
                } else if (link.kind === 'position') {
                  stroke =
                    link.direction === 'short'
                      ? 'rgba(241, 109, 121, 0.55)'
                      : 'rgba(101, 230, 178, 0.45)';
                } else if (link.kind === 'shared_factor') {
                  stroke = 'rgba(244, 184, 96, 0.35)';
                }

                return (
                  <line
                    key={link.id}
                    x1={s.x}
                    y1={s.y}
                    x2={t.x}
                    y2={t.y}
                    stroke={stroke}
                    strokeWidth={
                      isNewLink
                        ? 2.2
                        : link.kind === 'position'
                          ? Math.max(1.2, link.weight * 0.7)
                          : 1.3
                    }
                    strokeDasharray={link.kind === 'shared_factor' ? '4 4' : undefined}
                    opacity={focusNodeId ? (isHighlighted ? 0.95 : 0.12) : isNewLink ? 1 : 0.75}
                  />
                );
              })}

              {/* Nodes */}
              {simNodes.map((node) => {
                const r = getNodeRadius(node);
                const isSelected = selectedNodeId === node.id;
                const isNewNode = newHighlights.nodes.has(node.id);
                const isConnected = !focusNodeId || connectedIds.has(node.id);
                const opacity = isConnected ? 1 : 0.22;

                const isCrowded = (node.crowdingScore ?? 0) >= 70;
                const fill =
                  node.kind === 'sector'
                    ? '#17222E'
                    : node.kind === 'asset'
                      ? '#111923'
                      : node.longRatio >= 0.5
                        ? '#0F2922'
                        : '#2A1419';

                const stroke =
                  isSelected
                    ? '#F0F4F8'
                    : isNewNode
                      ? '#65E6B2'
                      : node.kind === 'sector'
                        ? '#65B8FF'
                        : node.kind === 'asset'
                          ? isCrowded
                            ? '#F4B860'
                            : '#8996A5'
                          : node.longRatio >= 0.5
                            ? '#65E6B2'
                            : '#F16D79';

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    opacity={opacity}
                    className="cursor-pointer"
                    onPointerEnter={() => setHoveredId(node.id)}
                    onPointerLeave={() => setHoveredId(null)}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      dragRef.current = {
                        type: 'node',
                        nodeId: node.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origPanX: pan.x,
                        origPanY: pan.y,
                        moved: false,
                      };
                    }}
                  >
                    {/* Newly detected relationship ring */}
                    {isNewNode && (
                      <circle
                        r={r + 7}
                        fill="none"
                        stroke="#65E6B2"
                        strokeWidth="1.4"
                      />
                    )}

                    {/* Crowding outer ring */}
                    {isCrowded && !isNewNode && (
                      <circle
                        r={r + 5}
                        fill="none"
                        stroke="rgba(244, 184, 96, 0.45)"
                        strokeWidth="1.2"
                        strokeDasharray="3 3"
                      />
                    )}

                    {node.kind === 'asset' ? (
                      <rect
                        x={-r}
                        y={-r * 0.78}
                        width={r * 2}
                        height={r * 1.56}
                        rx={6}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSelected ? 2 : 1.4}
                      />
                    ) : (
                      <circle
                        r={r}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSelected ? 2 : 1.4}
                      />
                    )}

                    <text
                      y={node.kind === 'trader' ? r + 13 : 3.5}
                      textAnchor="middle"
                      fill="#F0F4F8"
                      fontSize={node.kind === 'sector' ? 11 : node.kind === 'asset' ? 11 : 10}
                      fontWeight={node.kind === 'trader' ? 500 : 600}
                      fontFamily={
                        node.kind === 'sector'
                          ? 'Manrope, sans-serif'
                          : 'IBM Plex Mono, monospace'
                      }
                    >
                      {node.kind === 'sector' && node.label.length > 16
                        ? `${node.label.slice(0, 15)}…`
                        : node.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Newly detected relationship notification */}
        {newChangeCount > 0 && (
          <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-[8px] bg-[#111923]/95 border border-[#65E6B2]/35 px-2.5 py-1.5 font-mono text-[11px] text-[#65E6B2]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              +{newHighlights.nodes.size} nodes · +{newHighlights.links.size} links updated
            </span>
          </div>
        )}

        {/* Zoom Controls */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-[10px] bg-[#111923]/90 border border-white/[0.08] p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="h-7 w-7 flex items-center justify-center rounded-md text-[#8996A5] hover:bg-[#17222E] hover:text-[#F0F4F8]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="h-7 w-7 flex items-center justify-center rounded-md text-[#8996A5] hover:bg-[#17222E] hover:text-[#F0F4F8]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Reset zoom and pan"
            className="h-7 w-7 flex items-center justify-center rounded-md text-[#8996A5] hover:bg-[#17222E] hover:text-[#F0F4F8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Hover Tooltip */}
        {hoveredNode && (
          <div className="pointer-events-none absolute top-3 left-3 max-w-xs rounded-[10px] bg-[#111923]/95 border border-white/[0.1] px-3 py-2.5 shadow-xl space-y-1">
            <div className="flex items-center justify-between gap-4">
              <span className="font-mono text-xs font-semibold text-[#F0F4F8]">
                {hoveredNode.label}
              </span>
              <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#65B8FF]">
                {hoveredNode.kind}
              </span>
            </div>
            <p className="text-xs text-[#8996A5]">{hoveredNode.sublabel}</p>
            <div className="flex items-center gap-3 pt-0.5 font-mono text-[11px] text-[#F0F4F8]">
              <span>{hoveredNode.positionCount} active positions</span>
              {hoveredNode.crowdingScore !== undefined && (
                <span className="text-[#F4B860]">
                  Crowding {hoveredNode.crowdingScore}/100
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#596777]">Click node to inspect full exposure</p>
          </div>
        )}

        {/* Hint overlay */}
        {!hoveredNode && filteredGraph.nodes.length > 0 && (
          <div className="pointer-events-none absolute bottom-3 left-3 hidden sm:flex items-center gap-2 text-[11px] text-[#596777]">
            <Maximize2 className="h-3 w-3" />
            <span>Drag nodes · Scroll to zoom · Selection preserved on live refresh</span>
          </div>
        )}
      </div>
    </div>
  );
}
