import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ComponentRef,
  type RefObject,
} from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type {
  ArithmeticResponse,
  ConceptNode,
  Point3D,
  TopologicalLoop,
} from "../api/client.ts";
import { buildCategoryColorMap, DEFAULT_NODE_COLOR } from "../lib/colors.ts";
import {
  useCartographerStore,
  type ProjectionMode,
} from "../store/useCartographerStore.ts";

const BACKGROUND_COLOR = "#09090b";
const NODE_RADIUS = 0.26;
const SELECTED_SCALE = 1.35;
const DAMPING_RATE = 8;
const SETTLE_EPSILON_SQ = 1e-5;
const CLICK_DRAG_THRESHOLD = 4;

const POSITIVE_COLOR = "#22c55e";
const NEGATIVE_COLOR = "#f43f5e";
const RESULTANT_COLOR = "#f59e0b";
const RESULTANT_GLOW_COLOR = "#fbbf24";
const LOOP_COLOR = "#38bdf8";
const LOOP_MIN_OPACITY = 0.35;
const LOOP_MAX_OPACITY = 0.9;
const DISABLE_RAYCAST = () => {};

const DUMMY_OBJECT = new THREE.Object3D();
const TARGET_VECTOR = new THREE.Vector3();
const INSTANCE_COLOR = new THREE.Color();
const INITIAL_LINE_POINTS: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 0],
];

function getNodePoint(node: ConceptNode, projection: ProjectionMode): Point3D {
  return node[projection];
}

function getProjectedResultPoint(
  result: ArithmeticResponse,
  projection: ProjectionMode,
): Point3D {
  return projection === "pca" ? result.projected_pca : result.projected_umap;
}

function writeInstanceMatrix(
  mesh: THREE.InstancedMesh,
  index: number,
  position: THREE.Vector3,
  scale: number,
) {
  DUMMY_OBJECT.position.copy(position);
  DUMMY_OBJECT.scale.setScalar(scale);
  DUMMY_OBJECT.updateMatrix();
  mesh.setMatrixAt(index, DUMMY_OBJECT.matrix);
}

interface HoverTooltipProps {
  node: ConceptNode;
  position: Point3D;
  color: string;
}

function HoverTooltip({ node, position, color }: HoverTooltipProps) {
  return (
    <Html
      position={[position.x, position.y + NODE_RADIUS * 1.8, position.z]}
      center
      style={{ pointerEvents: "none" }}
    >
      <div className="whitespace-nowrap rounded-lg border border-zinc-700/80 bg-zinc-900/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur">
        <div className="font-medium text-zinc-100">{node.label}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-zinc-400">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span>{node.category}</span>
        </div>
      </div>
    </Html>
  );
}

interface DynamicLineProps {
  getStart: () => THREE.Vector3 | null;
  getEnd: () => THREE.Vector3 | null;
  color: string;
  lineWidth: number;
  opacity?: number;
  dashed?: boolean;
}

function DynamicLine({
  getStart,
  getEnd,
  color,
  lineWidth,
  opacity = 0.85,
  dashed = false,
}: DynamicLineProps) {
  const lineRef = useRef<ComponentRef<typeof Line>>(null);
  const lastCoordsRef = useRef<Float32Array>(new Float32Array(6));
  const initializedRef = useRef(false);

  const syncLine = () => {
    const line = lineRef.current;
    const start = getStart();
    const end = getEnd();
    if (!line || !start || !end) return;

    const prev = lastCoordsRef.current;
    if (
      initializedRef.current &&
      prev[0] === start.x &&
      prev[1] === start.y &&
      prev[2] === start.z &&
      prev[3] === end.x &&
      prev[4] === end.y &&
      prev[5] === end.z
    ) {
      return;
    }

    prev[0] = start.x;
    prev[1] = start.y;
    prev[2] = start.z;
    prev[3] = end.x;
    prev[4] = end.y;
    prev[5] = end.z;
    initializedRef.current = true;

    line.geometry.setPositions([
      start.x,
      start.y,
      start.z,
      end.x,
      end.y,
      end.z,
    ]);
    line.computeLineDistances();
  };

  useLayoutEffect(() => {
    initializedRef.current = false;
    syncLine();
  });

  useFrame(() => {
    syncLine();
  });

  return (
    <Line
      ref={lineRef}
      points={INITIAL_LINE_POINTS}
      color={color}
      lineWidth={lineWidth}
      transparent
      opacity={opacity}
      dashed={dashed}
      dashSize={0.35}
      gapSize={0.2}
    />
  );
}

interface NodeHaloProps {
  index: number;
  positionsRef: RefObject<THREE.Vector3[]>;
  color: string;
  radius?: number;
}

function NodeHalo({
  index,
  positionsRef,
  color,
  radius = NODE_RADIUS * 1.9,
}: NodeHaloProps) {
  const meshRef = useRef<THREE.Mesh>(null);

  useLayoutEffect(() => {
    const pos = positionsRef.current[index];
    if (meshRef.current && pos) {
      meshRef.current.position.copy(pos);
    }
  }, [index, positionsRef]);

  useFrame(() => {
    const pos = positionsRef.current[index];
    if (meshRef.current && pos) {
      meshRef.current.position.copy(pos);
    }
  });

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[radius, 18, 18]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.28}
        depthWrite={false}
      />
    </mesh>
  );
}

interface ArithmeticOverlayProps {
  result: ArithmeticResponse;
  projection: ProjectionMode;
  positiveIndices: number[];
  negativeIndices: number[];
  topNeighborIndex: number | null;
  positionsRef: RefObject<THREE.Vector3[]>;
}

function ArithmeticOverlay({
  result,
  projection,
  positiveIndices,
  negativeIndices,
  topNeighborIndex,
  positionsRef,
}: ArithmeticOverlayProps) {
  const markerGroupRef = useRef<THREE.Group>(null);
  const octahedronRef = useRef<THREE.Mesh>(null);
  const resultPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const initializedRef = useRef(false);

  useLayoutEffect(() => {
    const target = getProjectedResultPoint(result, projection);
    if (!initializedRef.current) {
      resultPosRef.current.set(target.x, target.y, target.z);
      initializedRef.current = true;
    }
    if (markerGroupRef.current) {
      markerGroupRef.current.position.copy(resultPosRef.current);
    }
  }, [result, projection]);

  useFrame((_, delta) => {
    const target = getProjectedResultPoint(result, projection);
    TARGET_VECTOR.set(target.x, target.y, target.z);
    const alpha = 1 - Math.exp(-DAMPING_RATE * delta);
    resultPosRef.current.lerp(TARGET_VECTOR, alpha);
    if (resultPosRef.current.distanceToSquared(TARGET_VECTOR) <= SETTLE_EPSILON_SQ) {
      resultPosRef.current.copy(TARGET_VECTOR);
    }
    if (markerGroupRef.current) {
      markerGroupRef.current.position.copy(resultPosRef.current);
    }
    if (octahedronRef.current) {
      octahedronRef.current.rotation.y += delta * 0.9;
    }
  });

  const getResultPos = () => resultPosRef.current;

  return (
    <group>
      <group ref={markerGroupRef}>
        <mesh ref={octahedronRef}>
          <octahedronGeometry args={[0.42, 0]} />
          <meshStandardMaterial
            color={RESULTANT_COLOR}
            emissive={RESULTANT_COLOR}
            emissiveIntensity={0.85}
            roughness={0.2}
            metalness={0.35}
          />
        </mesh>
        <mesh>
          <octahedronGeometry args={[0.6, 0]} />
          <meshBasicMaterial
            color={RESULTANT_GLOW_COLOR}
            transparent
            opacity={0.22}
            depthWrite={false}
          />
        </mesh>
        <pointLight color={RESULTANT_GLOW_COLOR} intensity={2.2} distance={6} />
      </group>

      {positiveIndices.map((idx) => (
        <DynamicLine
          key={`pos-line-${idx}`}
          getStart={() => positionsRef.current[idx] ?? null}
          getEnd={getResultPos}
          color={POSITIVE_COLOR}
          lineWidth={2}
          opacity={0.85}
        />
      ))}

      {negativeIndices.map((idx) => (
        <DynamicLine
          key={`neg-line-${idx}`}
          getStart={() => positionsRef.current[idx] ?? null}
          getEnd={getResultPos}
          color={NEGATIVE_COLOR}
          lineWidth={2}
          opacity={0.85}
        />
      ))}

      {topNeighborIndex !== null && (
        <>
          <DynamicLine
            key={`neighbor-line-${topNeighborIndex}`}
            getStart={getResultPos}
            getEnd={() => positionsRef.current[topNeighborIndex] ?? null}
            color={RESULTANT_GLOW_COLOR}
            lineWidth={2.2}
            opacity={0.95}
            dashed
          />
          <NodeHalo
            index={topNeighborIndex}
            positionsRef={positionsRef}
            color={RESULTANT_GLOW_COLOR}
            radius={NODE_RADIUS * 1.8}
          />
        </>
      )}
    </group>
  );
}

function getClosedLoopIndices(
  nodeIndices: number[],
  nodeCount: number,
): number[] {
  const valid = nodeIndices.filter((idx) => idx >= 0 && idx < nodeCount);
  if (valid.length < 2) return [];
  if (valid[0] !== valid[valid.length - 1]) {
    return [...valid, valid[0]];
  }
  return valid;
}

function computeLoopOpacity(
  persistence: number,
  maxPersistence: number,
): number {
  const normalized =
    maxPersistence > 0
      ? Math.min(1, Math.max(0, persistence / maxPersistence))
      : 1;
  return LOOP_MIN_OPACITY + normalized * (LOOP_MAX_OPACITY - LOOP_MIN_OPACITY);
}

interface TopologyLoopRingProps {
  closedIndices: number[];
  nodes: ConceptNode[];
  projection: ProjectionMode;
  positionsRef: RefObject<THREE.Vector3[]>;
  opacity: number;
}

function TopologyLoopRing({
  closedIndices,
  nodes,
  projection,
  positionsRef,
  opacity,
}: TopologyLoopRingProps) {
  const lineRef = useRef<ComponentRef<typeof Line>>(null);
  const coordsRef = useRef<Float32Array>(
    new Float32Array(closedIndices.length * 3),
  );
  const initializedRef = useRef(false);

  const initialPoints = useMemo<[number, number, number][]>(() => {
    const positions = positionsRef.current;
    const currentProjection = useCartographerStore.getState().projection;
    return closedIndices.map((idx) => {
      const live = positions[idx];
      if (live) {
        return [live.x, live.y, live.z];
      }
      const fallback = getNodePoint(nodes[idx], currentProjection);
      return [fallback.x, fallback.y, fallback.z];
    });
  }, [closedIndices, nodes, positionsRef]);

  const syncLoop = () => {
    const line = lineRef.current;
    if (!line) return;

    const neededLength = closedIndices.length * 3;
    if (coordsRef.current.length !== neededLength) {
      coordsRef.current = new Float32Array(neededLength);
      initializedRef.current = false;
    }

    const coords = coordsRef.current;
    const positions = positionsRef.current;
    let changed = !initializedRef.current;

    for (let i = 0; i < closedIndices.length; i++) {
      const idx = closedIndices[i];
      const point = positions[idx] ?? getNodePoint(nodes[idx], projection);
      const offset = i * 3;
      if (
        coords[offset] !== point.x ||
        coords[offset + 1] !== point.y ||
        coords[offset + 2] !== point.z
      ) {
        coords[offset] = point.x;
        coords[offset + 1] = point.y;
        coords[offset + 2] = point.z;
        changed = true;
      }
    }

    if (!changed) return;
    initializedRef.current = true;
    line.geometry.setPositions(coords);
  };

  useLayoutEffect(() => {
    initializedRef.current = false;
    syncLoop();
  });

  useFrame(() => {
    syncLoop();
  });

  return (
    <Line
      ref={lineRef}
      points={initialPoints}
      color={LOOP_COLOR}
      lineWidth={2}
      transparent
      opacity={opacity}
      depthWrite={false}
      raycast={DISABLE_RAYCAST}
    />
  );
}

interface TopologyLoopsProps {
  nodes: ConceptNode[];
  loops: TopologicalLoop[];
  projection: ProjectionMode;
  positionsRef: RefObject<THREE.Vector3[]>;
}

function TopologyLoops({
  nodes,
  loops,
  projection,
  positionsRef,
}: TopologyLoopsProps) {
  const showTopology = useCartographerStore((s) => s.showTopology);
  const persistenceThreshold = useCartographerStore(
    (s) => s.persistenceThreshold,
  );

  const maxPersistence = useMemo(
    () => loops.reduce((max, loop) => Math.max(max, loop.persistence), 0),
    [loops],
  );

  const visibleRings = useMemo(() => {
    if (!showTopology) return [];
    return loops
      .filter((loop) => loop.persistence >= persistenceThreshold)
      .map((loop) => ({
        id: loop.id,
        closedIndices: getClosedLoopIndices(loop.node_indices, nodes.length),
        opacity: computeLoopOpacity(loop.persistence, maxPersistence),
      }))
      .filter((ring) => ring.closedIndices.length >= 2);
  }, [showTopology, loops, persistenceThreshold, nodes.length, maxPersistence]);

  if (visibleRings.length === 0) return null;

  return (
    <group>
      {visibleRings.map((ring) => (
        <TopologyLoopRing
          key={ring.id}
          closedIndices={ring.closedIndices}
          nodes={nodes}
          projection={projection}
          positionsRef={positionsRef}
          opacity={ring.opacity}
        />
      ))}
    </group>
  );
}

interface PointCloudProps {
  nodes: ConceptNode[];
  loops: TopologicalLoop[];
}

function PointCloud({ nodes, loops }: PointCloudProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const positionsRef = useRef<THREE.Vector3[]>([]);
  const settledRef = useRef(true);

  const projection = useCartographerStore((s) => s.projection);
  const prevProjectionRef = useRef(projection);
  const hoveredNodeIndex = useCartographerStore((s) => s.hoveredNodeIndex);
  const setHoveredNodeIndex = useCartographerStore(
    (s) => s.setHoveredNodeIndex,
  );
  const positiveIds = useCartographerStore((s) => s.positiveIds);
  const negativeIds = useCartographerStore((s) => s.negativeIds);
  const addNodeToEquation = useCartographerStore((s) => s.addNodeToEquation);
  const arithmeticResult = useCartographerStore((s) => s.arithmeticResult);

  const colorMap = useMemo(
    () => buildCategoryColorMap(nodes.map((node) => node.category)),
    [nodes],
  );

  const indexById = useMemo(() => {
    const map = new Map<string, number>();
    nodes.forEach((node, index) => map.set(node.id, index));
    return map;
  }, [nodes]);

  const positiveSet = useMemo(() => new Set(positiveIds), [positiveIds]);
  const negativeSet = useMemo(() => new Set(negativeIds), [negativeIds]);

  const positiveIndices = useMemo(
    () =>
      positiveIds
        .map((id) => indexById.get(id))
        .filter((idx): idx is number => idx !== undefined),
    [positiveIds, indexById],
  );

  const negativeIndices = useMemo(
    () =>
      negativeIds
        .map((id) => indexById.get(id))
        .filter((idx): idx is number => idx !== undefined),
    [negativeIds, indexById],
  );

  const topNeighborIndex = useMemo(() => {
    const topId = arithmeticResult?.neighbors[0]?.id;
    return topId !== undefined ? (indexById.get(topId) ?? null) : null;
  }, [arithmeticResult, indexById]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const initialProjection = useCartographerStore.getState().projection;
    const initialPositions: THREE.Vector3[] = [];

    nodes.forEach((node, index) => {
      const point = getNodePoint(node, initialProjection);
      const vector = new THREE.Vector3(point.x, point.y, point.z);
      initialPositions.push(vector);
      writeInstanceMatrix(mesh, index, vector, 1);

      INSTANCE_COLOR.set(colorMap[node.category] ?? DEFAULT_NODE_COLOR);
      mesh.setColorAt(index, INSTANCE_COLOR);
    });

    positionsRef.current = initialPositions;
    settledRef.current = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [nodes, colorMap]);

  useEffect(() => {
    const mesh = meshRef.current;
    const positions = positionsRef.current;
    if (!mesh || positions.length !== nodes.length) return;

    nodes.forEach((node, index) => {
      const isPositive = positiveSet.has(node.id);
      const isNegative = negativeSet.has(node.id);
      const scale = isPositive || isNegative ? SELECTED_SCALE : 1;

      writeInstanceMatrix(mesh, index, positions[index], scale);

      if (isPositive) {
        INSTANCE_COLOR.set(POSITIVE_COLOR);
      } else if (isNegative) {
        INSTANCE_COLOR.set(NEGATIVE_COLOR);
      } else {
        INSTANCE_COLOR.set(colorMap[node.category] ?? DEFAULT_NODE_COLOR);
      }
      mesh.setColorAt(index, INSTANCE_COLOR);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [nodes, colorMap, positiveSet, negativeSet]);

  useEffect(() => {
    if (prevProjectionRef.current === projection) return;
    prevProjectionRef.current = projection;
    settledRef.current = false;
    if (meshRef.current) {
      meshRef.current.boundingSphere = null;
    }
  }, [projection]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh || settledRef.current) return;

    const positions = positionsRef.current;
    if (positions.length !== nodes.length) return;

    const alpha = 1 - Math.exp(-DAMPING_RATE * delta);
    let maxDistSq = 0;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const target = getNodePoint(node, projection);
      TARGET_VECTOR.set(target.x, target.y, target.z);

      const current = positions[i];
      current.lerp(TARGET_VECTOR, alpha);

      const distSq = current.distanceToSquared(TARGET_VECTOR);
      if (distSq > maxDistSq) {
        maxDistSq = distSq;
      }

      if (distSq <= SETTLE_EPSILON_SQ) {
        current.copy(TARGET_VECTOR);
      }
      const scale =
        positiveSet.has(node.id) || negativeSet.has(node.id)
          ? SELECTED_SCALE
          : 1;
      writeInstanceMatrix(mesh, i, current, scale);
    }

    mesh.instanceMatrix.needsUpdate = true;

    if (maxDistSq <= SETTLE_EPSILON_SQ) {
      settledRef.current = true;
      mesh.computeBoundingSphere();
    }
  });

  useEffect(() => {
    document.body.style.cursor =
      hoveredNodeIndex !== null ? "pointer" : "auto";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [hoveredNodeIndex]);

  const handlePointerMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const nextIndex = event.instanceId ?? null;
    if (nextIndex !== hoveredNodeIndex) {
      setHoveredNodeIndex(nextIndex);
    }
  };

  const handlePointerOut = () => {
    setHoveredNodeIndex(null);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > CLICK_DRAG_THRESHOLD) return;
    const index = event.instanceId;
    if (index === undefined) return;
    const node = nodes[index];
    if (node) {
      addNodeToEquation(node.id);
    }
  };

  const hoveredNode =
    hoveredNodeIndex !== null ? (nodes[hoveredNodeIndex] ?? null) : null;

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, nodes.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <sphereGeometry args={[NODE_RADIUS, 20, 20]} />
        <meshStandardMaterial roughness={0.35} metalness={0.1} />
      </instancedMesh>

      <TopologyLoops
        nodes={nodes}
        loops={loops}
        projection={projection}
        positionsRef={positionsRef}
      />

      {positiveIndices.map((idx) => (
        <NodeHalo
          key={`pos-halo-${idx}`}
          index={idx}
          positionsRef={positionsRef}
          color={POSITIVE_COLOR}
        />
      ))}

      {negativeIndices.map((idx) => (
        <NodeHalo
          key={`neg-halo-${idx}`}
          index={idx}
          positionsRef={positionsRef}
          color={NEGATIVE_COLOR}
        />
      ))}

      {arithmeticResult && (
        <ArithmeticOverlay
          result={arithmeticResult}
          projection={projection}
          positiveIndices={positiveIndices}
          negativeIndices={negativeIndices}
          topNeighborIndex={topNeighborIndex}
          positionsRef={positionsRef}
        />
      )}

      {hoveredNode && (
        <HoverTooltip
          node={hoveredNode}
          position={getNodePoint(hoveredNode, projection)}
          color={colorMap[hoveredNode.category] ?? DEFAULT_NODE_COLOR}
        />
      )}
    </group>
  );
}

export function Scene3D() {
  const dataset = useCartographerStore((s) => s.dataset);

  return (
    <div className="h-screen w-screen">
      <Canvas camera={{ position: [0, 4, 24], fov: 50 }} dpr={[1, 2]}>
        <color attach="background" args={[BACKGROUND_COLOR]} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[12, 16, 14]} intensity={1.1} />
        <directionalLight position={[-10, -8, -12]} intensity={0.35} />
        {dataset && dataset.nodes.length > 0 && (
          <PointCloud
            key={dataset.dataset_id}
            nodes={dataset.nodes}
            loops={dataset.loops}
          />
        )}
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
      </Canvas>
    </div>
  );
}
