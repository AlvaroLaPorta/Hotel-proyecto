import { Component, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { computeFloorGeometry, WORLD } from './floorGeometry';
import { roomMatchesFilter } from './roomSignals';
import { roomStatus } from './roomStatus';
import BadgeOverlay3D from './scene3d/BadgeOverlay3D';
import BuildingShell3D from './scene3d/BuildingShell3D';
import Room3D from './scene3d/Room3D';
import SceneController3D from './scene3d/SceneController3D';
import styles from './Habitaciones.module.css';

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

function FloorLevel3D({
  geometry,
  floor,
  signals,
  selectedId,
  hoveredId,
  highlightedFilter,
  showSingleStoryTerrace,
  showGuidePosts,
  onSelect,
  onHover,
  onUnhover,
  groupRef,
}) {
  const filtering = Boolean(highlightedFilter);
  return (
    <group ref={groupRef}>
      <BuildingShell3D
        geometry={geometry}
        floor={floor}
        showSingleStoryTerrace={showSingleStoryTerrace}
        showGuidePosts={showGuidePosts}
      />
      {geometry.all.map((box) => {
        const signal = signals.get(box.room.id);
        const status = signal?.status ?? roomStatus(box.room);
        const selected = box.room.id === selectedId;
        const highlighted = roomMatchesFilter(box.room, signal, highlightedFilter);
        const dimmed = filtering && !highlighted && !selected;
        return (
          <Room3D
            key={box.room.id}
            box={box}
            status={status}
            selected={selected}
            highlighted={highlighted}
            hovered={box.room.id === hoveredId}
            dimmed={dimmed}
            onSelect={onSelect}
            onHover={onHover}
            onUnhover={onUnhover}
          />
        );
      })}
    </group>
  );
}

export default function FloorPlan3D({
  rooms,
  floor,
  twoFloors,
  signals,
  selectedId,
  inspectedId,
  highlightedFilter,
  cameraCommand,
  onSelect,
  onInspect,
  onLeave,
  onWebGLFallback,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const floor2GroupRef = useRef(null);
  const keyLightRef = useRef(null);
  const badgeElsRef = useRef(new Map());
  const anchorsRef = useRef(new Map());
  const canvasElRef = useRef(null);
  const contextLossHandlerRef = useRef(null);
  const unmountingRef = useRef(false);
  const inspectedRoomRef = useRef(null);
  const hoverSourcesRef = useRef({ mesh: null, badge: null });

  const floor1Rooms = useMemo(() => rooms.filter((r) => r.piso === 1), [rooms]);
  const floor2Rooms = useMemo(() => rooms.filter((r) => r.piso === 2), [rooms]);
  const geo1 = useMemo(() => computeFloorGeometry(floor1Rooms, 1), [floor1Rooms]);
  const geo2 = useMemo(() => computeFloorGeometry(floor2Rooms, 2), [floor2Rooms]);

  const showFloor1 = twoFloors || floor === 1;
  const showFloor2 = twoFloors || floor === 2;

  // In 2-floor exploded mode, list PA (visually above) before PB (visually below) so ArrowUp/ArrowDown match screen order
  const visibleBoxes = useMemo(() => {
    if (twoFloors) return [...geo2.all, ...geo1.all];
    return floor === 2 ? geo2.all : geo1.all;
  }, [twoFloors, floor, geo1.all, geo2.all]);

  const selectedBox = useMemo(
    () => visibleBoxes.find((box) => box.room.id === selectedId) || null,
    [visibleBoxes, selectedId],
  );

  // Clean up pointer cursor and detach context-loss listener BEFORE R3F forces context loss on unmount
  useLayoutEffect(() => {
    unmountingRef.current = false;
    return () => {
      unmountingRef.current = true;
      document.body.style.cursor = '';
      if (canvasElRef.current && contextLossHandlerRef.current) {
        canvasElRef.current.removeEventListener('webglcontextlost', contextLossHandlerRef.current);
      }
      canvasElRef.current = null;
      contextLossHandlerRef.current = null;
    };
  }, []);

  // Watch real (unexpected) WebGL context loss on the underlying canvas
  const attachContextLoss = useCallback((state) => {
    const dom = state.gl.domElement;
    if (canvasElRef.current && contextLossHandlerRef.current) {
      canvasElRef.current.removeEventListener('webglcontextlost', contextLossHandlerRef.current);
    }
    const handleLost = (event) => {
      if (unmountingRef.current) return;
      event.preventDefault();
      onWebGLFallback?.();
    };
    canvasElRef.current = dom;
    contextLossHandlerRef.current = handleLost;
    dom.addEventListener('webglcontextlost', handleLost, { once: true });
  }, [onWebGLFallback]);

  const syncHoverState = useCallback(() => {
    const active = hoverSourcesRef.current.badge || hoverSourcesRef.current.mesh;
    if (active) {
      setHoveredId(active.id);
      inspectedRoomRef.current = active;
      const anchor = anchorsRef.current.get(active.id) || { xPct: 50, yPct: 50 };
      onInspect(active, { xPct: anchor.xPct, yPct: anchor.yPct });
    } else {
      setHoveredId(null);
      if (inspectedRoomRef.current) {
        inspectedRoomRef.current = null;
        onLeave();
      }
    }
  }, [onInspect, onLeave]);

  const handleMeshHover = useCallback((room) => {
    hoverSourcesRef.current.mesh = room;
    syncHoverState();
  }, [syncHoverState]);

  const handleMeshUnhover = useCallback((room) => {
    if (hoverSourcesRef.current.mesh?.id === room.id) {
      hoverSourcesRef.current.mesh = null;
      syncHoverState();
    }
  }, [syncHoverState]);

  const handleBadgeInspect = useCallback((room) => {
    hoverSourcesRef.current.badge = room;
    syncHoverState();
  }, [syncHoverState]);

  const handleBadgeLeave = useCallback((room) => {
    if (hoverSourcesRef.current.badge?.id === room.id) {
      hoverSourcesRef.current.badge = null;
      syncHoverState();
    }
  }, [syncHoverState]);

  // Reset hover state & cursor cleanly when switching floors or modes
  useLayoutEffect(() => {
    hoverSourcesRef.current.mesh = null;
    hoverSourcesRef.current.badge = null;
    inspectedRoomRef.current = null;
    setHoveredId(null);
    document.body.style.cursor = '';
  }, [floor, twoFloors]);

  const handleUserInteractStart = useCallback(() => {
    hoverSourcesRef.current.mesh = null;
    hoverSourcesRef.current.badge = null;
    document.body.style.cursor = '';
    if (inspectedRoomRef.current) {
      inspectedRoomRef.current = null;
      setHoveredId(null);
      onLeave();
    }
  }, [onLeave]);

  const titleLabel = twoFloors
    ? 'HOTEL KARIM · EDIFICIO COMPLETO (PB + PA) · MAQUETA 3D'
    : `HOTEL KARIM · ${floor === 1 ? 'PLANTA BAJA (PISO 1)' : 'PLANTA ALTA (PISO 2)'} · MAQUETA 3D`;

  return (
    <div
      className={styles.stage3D}
      data-perspective="true"
      data-two-floors={twoFloors ? 'true' : 'false'}
    >
      <div className={styles.stage3DHeader} aria-hidden="true">
        <span>{titleLabel}</span>
        <span>{`${visibleBoxes.length} UNIDADES`}</span>
      </div>

      <WebGLErrorBoundary onError={onWebGLFallback}>
        <Canvas
          frameloop="demand"
          shadows="percentage"
          dpr={[1, 1.5]}
          camera={{ fov: 38, near: 0.2, far: 140, position: [-4.2, 19.2, 21.8] }}
          gl={{ antialias: true, powerPreference: 'default' }}
          onCreated={attachContextLoss}
        >
          <color attach="background" args={['#eae0cf']} />

          {/* Local offline warm architectural lighting with crisp wall depth */}
          <hemisphereLight args={['#fffdf8', '#b8a68e', 0.96]} />
          <directionalLight
            ref={keyLightRef}
            position={[-13, 25, 16]}
            intensity={2.05}
            color="#fff6e6"
            castShadow
            shadow-autoUpdate={false}
            shadow-needsUpdate={true}
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0003}
            shadow-normalBias={0.04}
            shadow-camera-left={-22}
            shadow-camera-right={16}
            shadow-camera-top={16}
            shadow-camera-bottom={-14}
            shadow-camera-near={4}
            shadow-camera-far={65}
          />
          <directionalLight position={[16, 11, -14]} intensity={0.44} color="#d6e6f0" />

          {/* Architectural studio table plane */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.5, -WORLD.slabThickness - 0.01, 0.8]} receiveShadow>
            <planeGeometry args={[76, 52]} />
            <meshStandardMaterial color="#dfd4c1" roughness={0.95} />
          </mesh>

          {showFloor1 && (
            <FloorLevel3D
              geometry={geo1}
              floor={1}
              signals={signals}
              selectedId={selectedId}
              hoveredId={hoveredId}
              highlightedFilter={highlightedFilter}
              showSingleStoryTerrace={twoFloors}
              onSelect={onSelect}
              onHover={handleMeshHover}
              onUnhover={handleMeshUnhover}
            />
          )}

          {showFloor2 && (
            <FloorLevel3D
              groupRef={floor2GroupRef}
              geometry={geo2}
              floor={2}
              signals={signals}
              selectedId={selectedId}
              hoveredId={hoveredId}
              highlightedFilter={highlightedFilter}
              showSingleStoryTerrace={false}
              showGuidePosts={twoFloors}
              onSelect={onSelect}
              onHover={handleMeshHover}
              onUnhover={handleMeshUnhover}
            />
          )}

          <SceneController3D
            floor={floor}
            twoFloors={twoFloors}
            rooms={rooms}
            selectedBox={selectedBox}
            selectedId={selectedId}
            hoveredId={hoveredId}
            cameraCommand={cameraCommand}
            visibleBoxes={visibleBoxes}
            floor2GroupRef={floor2GroupRef}
            keyLightRef={keyLightRef}
            badgeElsRef={badgeElsRef}
            anchorsRef={anchorsRef}
            onUserInteractStart={handleUserInteractStart}
          />
        </Canvas>
      </WebGLErrorBoundary>

      <BadgeOverlay3D
        boxes={visibleBoxes}
        signals={signals}
        selectedId={selectedId}
        inspectedId={inspectedId}
        highlightedFilter={highlightedFilter}
        compact={twoFloors}
        badgeElsRef={badgeElsRef}
        onSelect={onSelect}
        onInspectRoom={handleBadgeInspect}
        onLeaveRoom={handleBadgeLeave}
      />
    </div>
  );
}
