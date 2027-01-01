import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA_LIMITS, cameraPresetPose, roomFocusPose, WORLD } from '../floorGeometry';

const EPSILON = 0.04;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function SceneController3D({
  floor,
  twoFloors,
  rooms,
  selectedBox,
  selectedId,
  hoveredId,
  cameraCommand,
  visibleBoxes,
  floor2GroupRef,
  keyLightRef,
  badgeElsRef,
  anchorsRef,
  onUserInteractStart,
}) {
  const { camera, gl, size, invalidate } = useThree();
  const controlsRef = useRef(null);
  const animGoalRef = useRef(null);
  const floor2YRef = useRef(twoFloors ? WORLD.floorExplodedY : 0);
  const initializedRef = useRef(false);
  const projVecRef = useRef(new THREE.Vector3());
  const tmpPosRef = useRef(new THREE.Vector3());
  const tmpTargetRef = useRef(new THREE.Vector3());
  // Seed refs with mount-time values so mounting after Planta -> 3D never replays stale commands
  const prevCommandSeqRef = useRef(cameraCommand?.seq ?? 0);
  const prevSelectedIdRef = useRef(selectedBox?.room?.id ?? null);
  const prevViewKeyRef = useRef(`${floor}:${twoFloors}`);

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.8;
    controls.minPolarAngle = CAMERA_LIMITS.minPolarAngle;
    controls.maxPolarAngle = CAMERA_LIMITS.maxPolarAngle;
    controls.minDistance = CAMERA_LIMITS.minDistance;
    controls.maxDistance = CAMERA_LIMITS.maxDistance;

    const { targetBounds } = CAMERA_LIMITS;
    const handleChange = () => {
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, targetBounds.minX, targetBounds.maxX);
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, targetBounds.minY, targetBounds.maxY);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, targetBounds.minZ, targetBounds.maxZ);
      invalidate();
    };
    const handleStart = () => {
      animGoalRef.current = null;
      onUserInteractStart?.();
    };

    controls.addEventListener('change', handleChange);
    controls.addEventListener('start', handleStart);
    controlsRef.current = controls;

    // Initial pose immediately without animation (respects preselected room if returning from Planta)
    const initial = selectedBox
      ? roomFocusPose(selectedBox, { twoFloors })
      : cameraPresetPose('isometric', { floor, twoFloors });
    camera.position.set(...initial.position);
    controls.target.set(...initial.target);
    controls.update();
    if (floor2GroupRef.current) {
      floor2YRef.current = twoFloors ? WORLD.floorExplodedY : 0;
      floor2GroupRef.current.position.y = floor2YRef.current;
    }
    initializedRef.current = true;
    invalidate();

    return () => {
      controls.removeEventListener('change', handleChange);
      controls.removeEventListener('start', handleStart);
      controls.dispose();
      controlsRef.current = null;
    };
    // Mount once per Canvas instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, invalidate]);

  function applyCameraGoal(pose, immediate = false) {
    const controls = controlsRef.current;
    if (!controls || !pose) return;
    if (immediate || prefersReducedMotion()) {
      camera.position.set(...pose.position);
      controls.target.set(...pose.target);
      controls.update();
      animGoalRef.current = null;
    } else {
      animGoalRef.current = {
        position: new THREE.Vector3(...pose.position),
        target: new THREE.Vector3(...pose.target),
      };
    }
    invalidate();
  }

  // Respond to floor / 2-floor mode switches
  useEffect(() => {
    const viewKey = `${floor}:${twoFloors}`;
    if (!initializedRef.current) {
      prevViewKeyRef.current = viewKey;
      return;
    }
    if (prevViewKeyRef.current === viewKey) return;
    prevViewKeyRef.current = viewKey;
    const pose = cameraPresetPose('isometric', { floor, twoFloors });
    applyCameraGoal(pose, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floor, twoFloors]);

  // Respond to explicit camera preset buttons (Isométrica, Cenital, Restablecer)
  useEffect(() => {
    if (!cameraCommand || cameraCommand.seq === prevCommandSeqRef.current) return;
    prevCommandSeqRef.current = cameraCommand.seq;
    if (!initializedRef.current) return;
    const pose = cameraPresetPose(cameraCommand.preset, { floor, twoFloors });
    applyCameraGoal(pose, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraCommand, floor, twoFloors]);

  // Smooth auto-focus whenever a room is selected (by click, search, or keyboard)
  useEffect(() => {
    const nextId = selectedBox?.room?.id ?? null;
    if (nextId === prevSelectedIdRef.current) return;
    prevSelectedIdRef.current = nextId;
    if (!initializedRef.current || !selectedBox) return;
    const pose = roomFocusPose(selectedBox, { twoFloors });
    applyCameraGoal(pose, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBox, twoFloors]);

  // Refresh static shadow map only when geometry/rooms/floors change (not during pure camera orbit)
  useLayoutEffect(() => {
    if (keyLightRef?.current?.shadow) {
      keyLightRef.current.shadow.needsUpdate = true;
    }
    invalidate();
  }, [rooms, visibleBoxes, floor, twoFloors, size.width, size.height, keyLightRef, invalidate]);

  // Single deterministic frame pipeline:
  // 1) Update floor2 exploded elevation & camera transitions + OrbitControls damping
  // 2) Update camera matrices
  // 3) Project all visible room anchors 3D -> 2D screen pixels directly onto DOM button refs
  useFrame((state, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const delta = Math.min(rawDelta, 0.05);
    const lerpAlpha = 1 - Math.exp(-11 * delta);
    let keepAnimating = false;

    // 1a. Smooth 2-floor vertical separation (tracks live floor2YRef for both mesh & badges)
    const desiredFloor2Y = twoFloors ? WORLD.floorExplodedY : 0;
    if (floor2GroupRef.current) {
      const prevY = floor2YRef.current;
      if (prefersReducedMotion() || Math.abs(floor2YRef.current - desiredFloor2Y) < 0.01) {
        floor2YRef.current = desiredFloor2Y;
      } else {
        floor2YRef.current = THREE.MathUtils.lerp(floor2YRef.current, desiredFloor2Y, lerpAlpha);
        keepAnimating = true;
      }
      floor2GroupRef.current.position.y = floor2YRef.current;
      if (Math.abs(floor2YRef.current - prevY) > 0.001 && keyLightRef?.current?.shadow) {
        keyLightRef.current.shadow.needsUpdate = true;
      }
    } else {
      floor2YRef.current = desiredFloor2Y;
    }

    // 1b. Smooth camera goal transition
    const goal = animGoalRef.current;
    if (goal) {
      camera.position.lerp(goal.position, lerpAlpha);
      controls.target.lerp(goal.target, lerpAlpha);
      const posDist = camera.position.distanceTo(goal.position);
      const tgtDist = controls.target.distanceTo(goal.target);
      if (posDist < EPSILON && tgtDist < EPSILON) {
        camera.position.copy(goal.position);
        controls.target.copy(goal.target);
        animGoalRef.current = null;
      } else {
        keepAnimating = true;
      }
    }

    // 1c. OrbitControls damping update
    const prevPos = tmpPosRef.current.copy(camera.position);
    const prevTgt = tmpTargetRef.current.copy(controls.target);
    controls.update();
    if (camera.position.distanceToSquared(prevPos) > 1e-4 || controls.target.distanceToSquared(prevTgt) > 1e-4) {
      keepAnimating = true;
    }

    // 2. Ensure matrices are current before projecting DOM badges
    camera.updateMatrixWorld();

    // 3. Project every visible room anchor onto its DOM badge button
    const width = state.size.width;
    const height = state.size.height;
    const vec = projVecRef.current;
    const floor2Elevation = floor2YRef.current;

    for (const box of visibleBoxes) {
      const el = badgeElsRef.current.get(box.room.id);
      const elevation = box.floor === 2 ? floor2Elevation : 0;
      vec.set(box.worldBadge.x, box.worldBadge.y + elevation, box.worldBadge.z);
      vec.project(camera);

      const inFront = vec.z >= -1 && vec.z <= 1;
      const px = (vec.x * 0.5 + 0.5) * width;
      const py = (-vec.y * 0.5 + 0.5) * height;
      const xPct = width > 0 ? (px / width) * 100 : 50;
      const yPct = height > 0 ? (py / height) * 100 : 50;

      anchorsRef.current.set(box.room.id, { xPct, yPct, visible: inFront });

      if (el) {
        if (!inFront || width <= 0 || height <= 0) {
          el.style.visibility = 'hidden';
        } else {
          const depthZ = Math.max(1, Math.min(500, Math.round((1 - vec.z) * 250)));
          const boost = box.room.id === selectedId ? 200 : box.room.id === hoveredId ? 120 : 0;
          el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
          el.style.zIndex = String(depthZ + boost);
          el.style.visibility = 'visible';
        }
      }
    }

    if (keepAnimating) {
      invalidate();
    }
  });

  return null;
}
