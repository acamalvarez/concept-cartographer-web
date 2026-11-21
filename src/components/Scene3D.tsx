import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { ConceptNode } from "../api/client.ts";
import { buildCategoryColorMap, DEFAULT_NODE_COLOR } from "../lib/colors.ts";
import { useCartographerStore } from "../store/useCartographerStore.ts";

const BACKGROUND_COLOR = "#09090b";
const NODE_RADIUS = 0.26;

interface HoverTooltipProps {
  node: ConceptNode;
  color: string;
}

function HoverTooltip({ node, color }: HoverTooltipProps) {
  return (
    <Html
      position={[node.umap.x, node.umap.y + NODE_RADIUS * 1.8, node.umap.z]}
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

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    nodes.forEach((node, index) => {
      dummy.position.set(node.umap.x, node.umap.y, node.umap.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);

      color.set(colorMap[node.category] ?? DEFAULT_NODE_COLOR);
      mesh.setColorAt(index, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [nodes, colorMap]);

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
