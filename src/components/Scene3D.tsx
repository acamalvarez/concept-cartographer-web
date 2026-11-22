import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { ConceptNode, Point3D } from "../api/client.ts";
import { buildCategoryColorMap, DEFAULT_NODE_COLOR } from "../lib/colors.ts";
import {
  useCartographerStore,
  type ProjectionMode,
} from "../store/useCartographerStore.ts";

const BACKGROUND_COLOR = "#09090b";
const NODE_RADIUS = 0.26;
const DAMPING_RATE = 8;
const SETTLE_EPSILON_SQ = 1e-5;

const DUMMY_OBJECT = new THREE.Object3D();
const TARGET_VECTOR = new THREE.Vector3();
const INSTANCE_COLOR = new THREE.Color();

function getNodePoint(node: ConceptNode, projection: ProjectionMode): Point3D {
  return node[projection];
}

function writeInstanceMatrix(
  mesh: THREE.InstancedMesh,
  index: number,
  position: THREE.Vector3,
) {
  DUMMY_OBJECT.position.copy(position);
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

interface PointCloudProps {
  nodes: ConceptNode[];
}

function PointCloud({ nodes }: PointCloudProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const positionsRef = useRef<THREE.Vector3[]>([]);
  const settledRef = useRef(true);

  const projection = useCartographerStore((s) => s.projection);
  const prevProjectionRef = useRef(projection);
  const hoveredNodeIndex = useCartographerStore((s) => s.hoveredNodeIndex);
  const setHoveredNodeIndex = useCartographerStore(
    (s) => s.setHoveredNodeIndex,
  );

  const colorMap = useMemo(
    () => buildCategoryColorMap(nodes.map((node) => node.category)),
    [nodes],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const initialProjection = useCartographerStore.getState().projection;
    const initialPositions: THREE.Vector3[] = [];

    nodes.forEach((node, index) => {
      const point = getNodePoint(node, initialProjection);
      const vector = new THREE.Vector3(point.x, point.y, point.z);
      initialPositions.push(vector);
      writeInstanceMatrix(mesh, index, vector);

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
      const target = getNodePoint(nodes[i], projection);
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
      writeInstanceMatrix(mesh, i, current);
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

  const hoveredNode =
    hoveredNodeIndex !== null ? (nodes[hoveredNodeIndex] ?? null) : null;

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, nodes.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      >
        <sphereGeometry args={[NODE_RADIUS, 20, 20]} />
        <meshStandardMaterial roughness={0.35} metalness={0.1} />
      </instancedMesh>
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
          <PointCloud key={dataset.dataset_id} nodes={dataset.nodes} />
        )}
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
      </Canvas>
    </div>
  );
}
