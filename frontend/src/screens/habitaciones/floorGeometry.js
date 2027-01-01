export const ROOMS_PER_ROW = 5;

// Real architectural wing coordinates (plan units: 50 units = 1 meter).
// Room wing spans x: 0..920 (18.4 m), y: 0..476 (9.52 m).
// Common areas extend to the left (x < 0) and Patio Interno runs along the bottom (y > 476),
// so Floor 1 (PB: 293.62 m²) and Floor 2 (PA: 219.24 m²) align vertically over the room wing.
export const BUILDING = {
  width: 920,
  rowDepth: 196,
  corridorDepth: 84,
  height: 196 * 2 + 84,
  corridorY: 196,
  bottomRowY: 196 + 84,
  outerWall: 8,
  innerWall: 4,
  corridorWall: 5,
  patioDepth: 88,
  rightExitWidth: 38,
  pbLeftExtent: 440,
  paLeftExtent: 160,
};

export const WORLD = {
  pxPerMeter: 50,
  originPlanX: 360,
  originPlanY: 250,
  wallHeight: 2.35,
  innerWallHeight: 1.9,
  corridorWallHeight: 1.72,
  frontCutawayHeight: 0.68,
  slabThickness: 0.36,
  floorExplodedY: 7.4,
};

// Shared camera orbit/target bounds — every preset and roomFocusPose is tested against these exact limits
// so OrbitControls clamping never fights smooth lerp transitions under frameloop="demand".
export const CAMERA_LIMITS = {
  minPolarAngle: 0.08,
  maxPolarAngle: Math.PI / 2.22,
  minDistance: 6.5,
  maxDistance: 48,
  targetBounds: {
    minX: -18,
    maxX: 12,
    minY: -0.5,
    maxY: 9.5,
    minZ: -6.5,
    maxZ: 7.5,
  },
};

export function planToWorld(planX, planY, worldY = 0) {
  return {
    x: Number(((planX - WORLD.originPlanX) / WORLD.pxPerMeter).toFixed(3)),
    y: Number(worldY.toFixed(3)),
    z: Number(((planY - WORLD.originPlanY) / WORLD.pxPerMeter).toFixed(3)),
  };
}

function roomWeight(room) {
  if (room.uso_interno) return 0.92;
  if (room.tipo === 'grande') return 1.2;
  return 1;
}

// Paired back-to-back plumbing cores & door placements directly matching Hotel Karim's real floor plans.
function slotArchitecture(rowName, index, room, floor) {
  const isSpecial = Boolean(room.uso_interno);
  const isLast = index === ROOMS_PER_ROW - 1;
  const isPairedRight = index === 0 || index === 2;
  const bathSide = isPairedRight ? 'right' : 'left';
  const doorSide = isLast && floor === 2 ? 'right' : bathSide;
  const hasBath = !isSpecial;
  return { bathSide, doorSide, hasBath };
}

function layoutRow(rooms, rowName, y, floor) {
  if (!rooms.length) return [];
  const totalWeight = rooms.reduce((sum, room) => sum + roomWeight(room), 0);
  let cursor = 0;

  return rooms.map((room, index) => {
    const isLast = index === rooms.length - 1;
    const rawWidth = (BUILDING.width * roomWeight(room)) / totalWeight;
    const width = isLast ? BUILDING.width - cursor : Math.round(rawWidth);
    const { bathSide, doorSide, hasBath } = slotArchitecture(rowName, index, room, floor);

    const bathW = Math.min(54, Math.max(44, Math.round(width * 0.27)));
    const bathH = 60;
    const bathRect = hasBath
      ? {
          x: bathSide === 'left' ? cursor + 4 : cursor + width - bathW - 4,
          y: rowName === 'top' ? y + 4 : y + BUILDING.rowDepth - bathH - 4,
          w: bathW,
          h: bathH,
        }
      : null;

    const bedroomRect = hasBath
      ? {
          x: bathSide === 'left' ? cursor + bathW + 8 : cursor + 6,
          y: rowName === 'top' ? y + 10 : y + BUILDING.rowDepth - 84,
          w: Math.max(68, width - bathW - 14),
          h: 74,
        }
      : {
          x: cursor + 10,
          y: rowName === 'top' ? y + 14 : y + BUILDING.rowDepth - 88,
          w: Math.max(76, width - 20),
          h: 74,
        };

    const doorWidth = Math.min(34, Math.max(26, Math.round(width * 0.18)));
    const doorMargin = 16;
    const doorX = doorSide === 'left'
      ? cursor + doorMargin + doorWidth / 2
      : cursor + width - doorMargin - doorWidth / 2;
    const doorY = rowName === 'top' ? y + BUILDING.rowDepth : y;

    // Exterior window sits cleanly on the non-bathroom section of the outer wall
    let windowRect = null;
    if (!room.uso_interno) {
      const spanStart = hasBath && bathSide === 'left' ? cursor + bathW + 12 : cursor + 12;
      const spanEnd = hasBath && bathSide === 'right' ? cursor + width - bathW - 12 : cursor + width - 12;
      const span = Math.max(30, spanEnd - spanStart);
      const winW = Math.min(68, Math.max(34, Math.round(span * 0.66)));
      windowRect = {
        x: Math.round(spanStart + (span - winW) / 2),
        y: rowName === 'top' ? y : y + BUILDING.rowDepth,
        w: winW,
      };
    }

    const centerPlanX = cursor + width * 0.5;
    const centerPlanY = y + BUILDING.rowDepth * 0.5;
    const badgePlanX = cursor + width * 0.5;
    const badgePlanY = rowName === 'top' ? y + BUILDING.rowDepth * 0.64 : y + BUILDING.rowDepth * 0.36;

    const box = {
      room,
      floor,
      row: rowName,
      index,
      x: cursor,
      y,
      w: width,
      h: BUILDING.rowDepth,
      bathSide,
      doorSide,
      hasBath,
      bathRect,
      bedroomRect,
      doorX,
      doorY,
      doorWidth,
      windowRect,
      centerPlan: { x: centerPlanX, y: centerPlanY },
      badgePlan: { x: badgePlanX, y: badgePlanY },
      worldCenter: planToWorld(centerPlanX, centerPlanY, 0),
      worldBadge: planToWorld(badgePlanX, badgePlanY, 0.9),
      worldSize: {
        w: Number((width / WORLD.pxPerMeter).toFixed(3)),
        d: Number((BUILDING.rowDepth / WORLD.pxPerMeter).toFixed(3)),
      },
    };
    cursor += width;
    return box;
  });
}

// Single source of truth for architectural common areas (consumed by both BuildingShell3D and FloorPlan2D).
export function getFloorCommonAreas(floor) {
  if (floor === 2) {
    const left = BUILDING.paLeftExtent;
    return {
      leftExtent: left,
      footprint: { x: -left, y: 0, w: left + BUILDING.width, h: BUILDING.height },
      areas: [
        { id: 'pa-escalera', kind: 'stairs', label: 'Escalera', x: -148, y: 8, w: 76, h: 184 },
        { id: 'pa-hall', kind: 'hall', label: 'Acceso', x: -68, y: 0, w: 68, h: 280 },
        { id: 'pa-pool', kind: 'pool', label: 'Sala de pool', x: -left, y: 196, w: left, h: 280 },
      ],
      patio: {
        id: 'pa-patio-view',
        label: 'Vista a Patio Interno',
        x: -left,
        y: BUILDING.height,
        w: left + BUILDING.width,
        h: 40,
        overlook: true,
      },
      compact2D: {
        leftWidth: 168,
        patioHeight: 34,
        areas: [
          { id: 'pa-escalera', kind: 'stairs', label: 'Escalera', x: -168, y: 0, w: 168, h: 196 },
          { id: 'pa-hall', kind: 'hall', label: 'Acceso', x: -168, y: 196, w: 168, h: 84 },
          { id: 'pa-pool', kind: 'pool', label: 'Sala de pool', x: -168, y: 280, w: 168, h: 196 },
        ],
        patioLabel: 'VISTA A PATIO INTERNO (PLANTA BAJA)',
      },
    };
  }

  const left = BUILDING.pbLeftExtent;
  return {
    leftExtent: left,
    footprint: { x: -left, y: 0, w: left + BUILDING.width, h: BUILDING.height },
    angledDivider: { from: [-292, 0], to: [-274, 256] },
    entrance: { x: -left, yStart: 300, yEnd: 412 },
    areas: [
      {
        id: 'pb-comedor',
        kind: 'dining',
        label: 'Comedor',
        x: -left,
        y: 0,
        w: 166,
        h: 256,
        polygon: [[-left, 0], [-292, 0], [-274, 256], [-left, 256]],
      },
      {
        id: 'pb-cocina',
        kind: 'kitchen',
        label: 'Cocina',
        x: -292,
        y: 0,
        w: 92,
        h: 256,
        polygon: [[-292, 0], [-200, 0], [-200, 256], [-274, 256]],
      },
      { id: 'pb-servicio', kind: 'service', label: 'Lavadero / Planchado', x: -200, y: 0, w: 52, h: 256 },
      { id: 'pb-escalera', kind: 'stairs', label: 'Escalera', x: -148, y: 8, w: 76, h: 240 },
      { id: 'pb-oficina', kind: 'office', label: 'Oficina', x: -68, y: 0, w: 68, h: 196 },
      { id: 'pb-recepcion', kind: 'reception', label: 'Recepción', x: -left, y: 256, w: 280, h: 220 },
      { id: 'pb-hall', kind: 'hall', label: 'Hall / Salida', x: -160, y: 196, w: 160, h: 280 },
    ],
    patio: {
      id: 'pb-patio',
      label: 'Patio Interno',
      x: -left,
      y: BUILDING.height,
      w: left + BUILDING.width + BUILDING.rightExitWidth,
      h: BUILDING.patioDepth,
      rightExit: {
        x: BUILDING.width,
        y: BUILDING.corridorY,
        w: BUILDING.rightExitWidth,
        h: BUILDING.height - BUILDING.corridorY,
      },
      planters: [
        [-350, BUILDING.height + 48],
        [-80, BUILDING.height + 48],
        [260, BUILDING.height + 48],
        [720, BUILDING.height + 48],
      ],
    },
    compact2D: {
      leftWidth: 168,
      patioHeight: 34,
      areas: [
        { id: 'pb-comedor', kind: 'dining', label: 'Comedor', x: -168, y: 0, w: 86, h: 112 },
        { id: 'pb-cocina', kind: 'kitchen', label: 'Cocina / Lav.', x: -168, y: 112, w: 86, h: 84 },
        { id: 'pb-escalera', kind: 'stairs', label: 'Escalera', x: -82, y: 0, w: 82, h: 112 },
        { id: 'pb-oficina', kind: 'office', label: 'Oficina', x: -82, y: 112, w: 82, h: 84 },
        { id: 'pb-hall', kind: 'hall', label: 'Ingreso', x: -168, y: 196, w: 168, h: 84 },
        { id: 'pb-recepcion', kind: 'reception', label: 'Recepción', x: -168, y: 280, w: 168, h: 196 },
      ],
      patioLabel: 'PATIO INTERNO · SALIDA',
    },
  };
}

export function computeFloorGeometry(rooms, floor = 1) {
  const topRooms = rooms.slice(0, ROOMS_PER_ROW);
  const bottomRooms = rooms.slice(ROOMS_PER_ROW, ROOMS_PER_ROW * 2);
  const top = layoutRow(topRooms, 'top', 0, floor);
  const bottom = layoutRow(bottomRooms, 'bottom', BUILDING.bottomRowY, floor);
  const common = getFloorCommonAreas(floor);

  return {
    floor,
    building: BUILDING,
    top,
    bottom,
    all: [...top, ...bottom],
    corridor: {
      x: 0,
      y: BUILDING.corridorY,
      w: BUILDING.width,
      h: BUILDING.corridorDepth,
    },
    common,
  };
}

export function cameraPresetPose(preset, { floor = 1, twoFloors = false } = {}) {
  if (preset === 'top') {
    // Polar angle intentionally >= 0.14 rad (> CAMERA_LIMITS.minPolarAngle = 0.08) so OrbitControls never fights convergence
    if (twoFloors) {
      return { position: [-0.8, 33.0, 9.5], target: [-0.8, WORLD.floorExplodedY * 0.45, 0.2] };
    }
    if (floor === 2) {
      return { position: [0.6, 22.4, 3.6], target: [0.6, 0.1, -0.1] };
    }
    return { position: [-1.1, 27.2, 4.5], target: [-1.1, 0.1, 0.35] };
  }

  // Default / reset architectural 3/4 view
  if (twoFloors) {
    return { position: [-3.5, 21.4, 34.0], target: [-0.8, WORLD.floorExplodedY * 0.47, 0.2] };
  }
  if (floor === 2) {
    return { position: [-0.5, 14.8, 15.6], target: [0.7, 0.25, -0.15] };
  }
  return { position: [-2.8, 18.4, 20.8], target: [-1.25, 0.25, 0.35] };
}

export function roomFocusPose(box, { twoFloors = false } = {}) {
  const elevation = twoFloors && box.floor === 2 ? WORLD.floorExplodedY : 0;
  const { x, z } = box.worldCenter;
  return {
    target: [x, elevation + 0.45, z],
    position: [x - 1.3, elevation + 9.0, z + 9.4],
  };
}
