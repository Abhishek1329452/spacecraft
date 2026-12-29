"use client";

import { useCallback, useMemo, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, OrthographicCamera, PerspectiveCamera, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import type { FurnitureInstance, RoomOpening, RoomSettings } from "@spacecraft/shared";
import { useEditor } from "@/lib/store";

const material = (color: string, roughness = 0.78) => <meshStandardMaterial color={color} roughness={roughness} />;

function FurnitureModel({ item }: { item: FurnitureInstance }) {
  const [width, height, depth] = item.dimensions;
  const color = item.color;
  const wood = "#a9815c";
  if (item.category === "sofas" || item.category === "chairs") {
    const chair = item.category === "chairs";
    return (
      <group>
        <mesh position={[0, height * 0.33, 0]} castShadow receiveShadow>
          <boxGeometry args={[width * 0.88, height * 0.28, depth * 0.9]} />{material(color)}
        </mesh>
        <mesh position={[0, height * 0.67, -depth * 0.38]} castShadow>
          <boxGeometry args={[width * 0.9, height * 0.54, depth * 0.18]} />{material(color)}
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * width * 0.44, height * 0.38, 0]} castShadow>
            <boxGeometry args={[width * 0.12, height * 0.46, depth * 0.92]} />{material(chair ? color : "#6c7654")}
          </mesh>
        ))}
        {chair && <mesh position={[0, height * 0.72, depth * 0.12]} castShadow><boxGeometry args={[width * 0.72, height * 0.16, depth * 0.64]} />{material("#eee5d8")}</mesh>}
        {[[-0.36, 0.08], [0.36, 0.08], [-0.36, -0.34], [0.36, -0.34]].map(([x, z]) => (
          <mesh key={`${x}-${z}`} position={[x * width, height * 0.08, z * depth]} castShadow>
            <boxGeometry args={[0.07, height * 0.16, 0.07]} />{material(wood)}
          </mesh>
        ))}
      </group>
    );
  }
  if (item.category === "tables" || item.category === "storage" || item.category === "beds" || item.category === "rugs") {
    const rug = item.category === "rugs";
    const bed = item.category === "beds";
    const storage = item.category === "storage";
    return (
      <group>
        <mesh position={[0, rug ? 0.018 : bed ? height * 0.68 : height * 0.88, 0]} castShadow receiveShadow>
          <boxGeometry args={[width, rug ? 0.035 : bed ? height * 0.62 : height * 0.18, depth]} />{material(color)}
        </mesh>
        {bed && <mesh position={[0, height * 0.5, 0.02]} castShadow><boxGeometry args={[width * 0.92, height * 0.15, depth * 0.75]} />{material("#f1ece4")}</mesh>}
        {(item.category === "tables" || storage || bed) && !rug && (storage ? [-1] : [-1, 1]).flatMap((x) => (storage ? [-1, 1] : [-1, 1]).map((z) => (
          <mesh key={`${x}-${z}`} position={[x * width * 0.42, height * (storage ? 0.42 : 0.42), z * depth * 0.4]} castShadow>
            <boxGeometry args={[storage ? 0.07 : 0.1, height * 0.82, 0.1]} />{material(wood)}
          </mesh>
        )))}
        {bed && <mesh position={[0, height * 0.78, -depth * 0.44]} castShadow><boxGeometry args={[width, height * 0.42, 0.1]} />{material(wood)}</mesh>}
        {storage && <mesh position={[0, height * 0.88, 0]} castShadow><boxGeometry args={[width * 0.96, 0.05, depth * 0.94]} />{material("#c49b71")}</mesh>}
      </group>
    );
  }
  if (item.category === "lighting") {
    return (
      <group>
        <mesh position={[0, height * 0.08, 0]} castShadow><cylinderGeometry args={[0.17, 0.22, 0.07, 20]} />{material("#ad9877", 0.35)}</mesh>
        <mesh position={[0, height * 0.51, 0]} castShadow><cylinderGeometry args={[0.025, 0.035, height * 0.82, 12]} />{material("#8b7557", 0.35)}</mesh>
        <mesh position={[0, height * 0.88, 0]} castShadow><coneGeometry args={[0.2, 0.24, 20, 1, true]} />{material("#e8d9bd", 0.4)}</mesh>
        <pointLight position={[0, height * 0.84, 0]} intensity={0.28} color="#ffe7bf" distance={3} />
      </group>
    );
  }
  if (item.category === "plants") {
    return (
      <group>
        <mesh position={[0, 0.16, 0]} castShadow><cylinderGeometry args={[0.2, 0.16, 0.3, 18]} />{material("#b98e67")}</mesh>
        <mesh position={[0, height * 0.42, 0]} castShadow><cylinderGeometry args={[0.035, 0.05, height * 0.52, 9]} />{material("#765538")}</mesh>
        {Array.from({ length: 9 }, (_, i) => {
          const angle = i * Math.PI * 2 / 9;
          return <mesh key={i} position={[Math.cos(angle) * width * 0.3, height * (0.48 + (i % 3) * 0.08), Math.sin(angle) * depth * 0.3]} rotation={[0.2, angle, 0.48]} castShadow>
            <sphereGeometry args={[width * 0.19, 10, 8]} />{material(i % 2 ? color : "#71815f")}
          </mesh>;
        })}
      </group>
    );
  }
  return (
    <group>
      <mesh position={[0, height * 0.48, 0]} castShadow><cylinderGeometry args={[width * 0.27, width * 0.35, height * 0.82, 18]} />{material(color, 0.32)}</mesh>
      <mesh position={[0, height * 0.9, 0]} castShadow><sphereGeometry args={[width * 0.27, 16, 12]} />{material(color, 0.32)}</mesh>
    </group>
  );
}

function RoomWall({ wall, room, openings, onSelect, floorPlan }: {
  wall: RoomOpening["wall"];
  room: RoomSettings;
  openings: RoomOpening[];
  onSelect: (id: string) => void;
  floorPlan: boolean;
}) {
  const wallLength = wall === "back" ? room.width : room.length;
  const wallOpenings = openings.filter((opening) => opening.wall === wall);
  const wallSegments = (() => {
    const horizontalEdges = [-wallLength / 2, wallLength / 2];
    for (const opening of wallOpenings) {
      horizontalEdges.push(opening.offset - opening.width / 2, opening.offset + opening.width / 2);
    }
    horizontalEdges.sort((left, right) => left - right);
    const segments: { id: string; centerX: number; centerY: number; width: number; height: number }[] = [];
    for (let index = 0; index < horizontalEdges.length - 1; index += 1) {
      const left = horizontalEdges[index];
      const right = horizontalEdges[index + 1];
      if (right - left < 0.001) continue;
      const midpoint = (left + right) / 2;
      const cutouts = wallOpenings
        .filter((opening) => midpoint > opening.offset - opening.width / 2 && midpoint < opening.offset + opening.width / 2)
        .sort((first, second) => first.sillHeight - second.sillHeight);
      let floor = 0;
      for (const opening of cutouts) {
        if (opening.sillHeight > floor) {
          const height = opening.sillHeight - floor;
          segments.push({ id: `${index}-${floor}`, centerX: midpoint, centerY: floor + height / 2, width: right - left, height });
        }
        floor = Math.max(floor, opening.sillHeight + opening.height);
      }
      if (room.height > floor) {
        const height = room.height - floor;
        segments.push({ id: `${index}-${floor}`, centerX: midpoint, centerY: floor + height / 2, width: right - left, height });
      }
    }
    return segments;
  })();
  return (
    <>
      <group
        position={wall === "back"
          ? [0, 0, -room.length / 2]
          : [-room.width / 2, 0, 0]}
        rotation={wall === "left" ? [0, -Math.PI / 2, 0] : undefined}
      >
        {wallSegments.map((segment) => <mesh
          key={segment.id}
          position={[segment.centerX, segment.centerY, 0]}
          receiveShadow
        >
          <boxGeometry args={[segment.width, segment.height, 0.12]} />
          {material(room.wallColor)}
        </mesh>)}
      </group>
      {wallOpenings.map((opening) => (
        <OpeningVisual
          key={opening.id}
          opening={opening}
          room={room}
          onSelect={onSelect}
          floorPlan={floorPlan}
        />
      ))}
    </>
  );
}

function OpeningVisual({ opening, room, onSelect, floorPlan }: {
  opening: RoomOpening;
  room: RoomSettings;
  onSelect: (id: string) => void;
  floorPlan: boolean;
}) {
  const selected = useEditor((state) => state.selectedOpeningId === opening.id);
  const openingColor = selected ? "#52674e" : "#776b5a";
  const position: [number, number, number] = opening.wall === "back"
    ? [opening.offset, floorPlan ? 0.025 : 0, -room.length / 2 - 0.065]
    : [-room.width / 2 - 0.065, floorPlan ? 0.025 : 0, opening.offset];
  if (floorPlan) {
    return (
      <group
        position={position}
        rotation={opening.wall === "left" ? [0, -Math.PI / 2, 0] : undefined}
        onClick={(event) => { event.stopPropagation(); onSelect(opening.id); }}
      >
        {opening.type === "window"
          ? <mesh><boxGeometry args={[opening.width, 0.035, 0.14]} />{material(selected ? "#52674e" : "#829e99", 0.4)}</mesh>
          : <group position={[-opening.width / 2, 0, 0]} rotation={[0, -Math.PI / 4, 0]}>
            <mesh position={[opening.width / 2, 0, 0]}><boxGeometry args={[opening.width, 0.035, 0.045]} />{material(openingColor, 0.5)}</mesh>
          </group>}
      </group>
    );
  }
  return (
    <group
      position={position}
      rotation={opening.wall === "left" ? [0, -Math.PI / 2, 0] : undefined}
      onClick={(event) => { event.stopPropagation(); onSelect(opening.id); }}
    >
      {opening.type === "window" ? <>
        <mesh position={[0, opening.sillHeight + opening.height / 2, 0.015]}>
          <boxGeometry args={[opening.width - 0.08, opening.height - 0.08, 0.025]} />
          <meshStandardMaterial color="#b9d1d1" transparent opacity={0.45} roughness={0.18} />
        </mesh>
        <mesh position={[0, opening.sillHeight + opening.height / 2, 0.035]}>
          <boxGeometry args={[0.035, opening.height, 0.05]} />
          {material(openingColor, 0.4)}
        </mesh>
        {[-1, 1].map((side) => <mesh key={side} position={[side * (opening.width / 2 - 0.025), opening.sillHeight + opening.height / 2, 0.035]}>
          <boxGeometry args={[0.05, opening.height, 0.06]} />{material(openingColor, 0.4)}
        </mesh>)}
        {[-1, 1].map((edge) => <mesh key={edge} position={[0, opening.sillHeight + (edge === -1 ? 0.025 : opening.height - 0.025), 0.035]}>
          <boxGeometry args={[opening.width, 0.05, 0.06]} />{material(openingColor, 0.4)}
        </mesh>)}
      </> : <>
        {[-1, 1].map((side) => <mesh key={side} position={[side * (opening.width / 2 - 0.035), opening.height / 2, 0.035]}>
          <boxGeometry args={[0.07, opening.height, 0.08]} />{material(openingColor, 0.4)}
        </mesh>)}
        <mesh position={[0, opening.height - 0.035, 0.035]}>
          <boxGeometry args={[opening.width, 0.07, 0.08]} />{material(openingColor, 0.4)}
        </mesh>
        <group position={[-opening.width / 2, 0, 0.04]} rotation={[0, 0.62, 0]}>
          <mesh position={[opening.width / 2, opening.height / 2, 0]} castShadow>
            <boxGeometry args={[opening.width, opening.height, 0.045]} />
            {material("#a9815c", 0.58)}
          </mesh>
        </group>
      </>}
    </group>
  );
}

function Room({ children, floorPlan }: { children: React.ReactNode; floorPlan: boolean }) {
  const room = useEditor((state) => state.scene.room);
  const openings = useEditor((state) => state.scene.openings);
  const selectOpening = useEditor((state) => state.selectOpening);
  const gridVisible = useEditor((state) => state.gridVisible);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[room.width, room.length]} />
        {material(room.floorColor)}
      </mesh>
      <RoomWall wall="back" room={room} openings={openings} onSelect={selectOpening} floorPlan={floorPlan} />
      <RoomWall wall="left" room={room} openings={openings} onSelect={selectOpening} floorPlan={floorPlan} />
      {gridVisible && <Grid position={[0, 0.002, 0]} args={[room.width, room.length]} cellSize={0.25} cellThickness={0.35} cellColor="#7d8b73" sectionSize={1} sectionColor="#84937c" fadeDistance={16} infiniteGrid={false} />}
      {children}
    </group>
  );
}

function PlacedFurniture({ item }: { item: FurnitureInstance }) {
  const ref = useRef<THREE.Group>(null);
  const selected = useEditor((state) => state.selectedId === item.id);
  const tool = useEditor((state) => state.tool);
  const select = useEditor((state) => state.select);
  const updateFurniture = useEditor((state) => state.updateFurniture);
  const transformMode = tool === "select" ? "translate" : tool;
  const commitTransform = useCallback(() => {
    if (!ref.current) return;
    const object = ref.current;
    updateFurniture(item.id, {
      position: [object.position.x, object.position.y, object.position.z],
      rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
      scale: [object.scale.x, object.scale.y, object.scale.z]
    });
  }, [item.id, updateFurniture]);
  const contents = (
      <group
        ref={ref}
        position={item.position}
        rotation={item.rotation}
        scale={item.scale}
        onClick={(event) => { event.stopPropagation(); select(item.id); }}
      >
        <FurnitureModel item={item} />
        {selected && <mesh position={[0, item.dimensions[1] / 2, 0]}>
          <boxGeometry args={[item.dimensions[0] * 1.06, item.dimensions[1] * 1.06, item.dimensions[2] * 1.06]} />
          <meshBasicMaterial color="#667b61" wireframe transparent opacity={0.5} />
        </mesh>}
      </group>
  );
  return selected && tool !== "select"
    ? <TransformControls mode={transformMode} size={0.72} onMouseUp={commitTransform}>{contents}</TransformControls>
    : contents;
}

function SceneContents() {
  const items = useEditor((state) => state.scene.furniture);
  const floorPlan = useEditor((state) => state.floorPlan);
  const select = useEditor((state) => state.select);
  const selectOpening = useEditor((state) => state.selectOpening);
  const room = useEditor((state) => state.scene.room);
  const intensity = room.lightIntensity;
  const cameraTarget = useMemo(() => new THREE.Vector3(0, 0, 0), []);
  const floorPlanZoom = 9 / Math.max(room.width, room.length);
  return (
    <>
      {floorPlan
        ? <OrthographicCamera makeDefault position={[0, 12, 0]} rotation={[-Math.PI / 2, 0, 0]} zoom={floorPlanZoom} near={0.1} far={100} />
        : <PerspectiveCamera makeDefault position={[8, 7, 9]} fov={38} near={0.1} far={100} />}
      <OrbitControls makeDefault target={cameraTarget} minPolarAngle={floorPlan ? 0 : 0.28} maxPolarAngle={floorPlan ? 0.03 : Math.PI / 2.08} enableRotate={!floorPlan} />
      <color attach="background" args={["#dedbd5"]} />
      <ambientLight intensity={0.72} />
      <hemisphereLight args={["#fffaf0", "#8b857a", 0.8]} />
      <directionalLight position={[4, 8, 5]} intensity={intensity} castShadow shadow-mapSize={[1024, 1024]} />
      <Room floorPlan={floorPlan}>
        {items.map((item) => <PlacedFurniture key={item.id} item={item} />)}
      </Room>
      <mesh visible={false} onClick={() => { select(null); selectOpening(null); }} position={[0, -0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[100, 100]} />
        <meshBasicMaterial />
      </mesh>
    </>
  );
}

export function SceneCanvas() {
  const select = useEditor((state) => state.select);
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [8, 7, 9], fov: 38 }}
      gl={{ antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: true }}
      onPointerMissed={() => select(null)}
      style={{ width: "100%", height: "100%" }}
    >
      <SceneContents />
    </Canvas>
  );
}
