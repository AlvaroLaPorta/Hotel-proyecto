export const ROOMS_PER_ROW = 5;

export const BUILDING = {
  width: 920,
  rowDepth: 192,
  corridorDepth: 88,
  height: 192 * 2 + 88,
  corridorY: 192,
  bottomRowY: 192 + 88,
  outerWall: 8,
  innerWall: 4,
  corridorWall: 5,
};

function roomWeight(room) {
  if (room.uso_interno) return 0.9;
  if (room.tipo === 'grande') return 1.3;
  return 1;
}

function layoutRow(rooms, rowName, y) {
  if (!rooms.length) return [];
  const totalWeight = rooms.reduce((sum, room) => sum + roomWeight(room), 0);
  let cursor = 0;
  return rooms.map((room, index) => {
    const isLast = index === rooms.length - 1;
    const rawWidth = (BUILDING.width * roomWeight(room)) / totalWeight;
    const width = isLast ? BUILDING.width - cursor : Math.round(rawWidth);
    const box = {
      room,
      row: rowName,
      index,
      x: cursor,
      y,
      w: width,
      h: BUILDING.rowDepth,
      doorX: cursor + width * 0.5,
      doorY: rowName === 'top' ? y + BUILDING.rowDepth : y,
      doorWidth: Math.min(34, Math.max(26, width * 0.19)),
    };
    cursor += width;
    return box;
  });
}

export function computeFloorGeometry(rooms) {
  const topRooms = rooms.slice(0, ROOMS_PER_ROW);
  const bottomRooms = rooms.slice(ROOMS_PER_ROW);
  const top = layoutRow(topRooms, 'top', 0);
  const bottom = layoutRow(bottomRooms, 'bottom', BUILDING.bottomRowY);
  return {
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
  };
}

// Gentle architectural axonometric projection tailored for a 920x472 wide floor:
// keeps left-to-right room reading natural while giving real vertical wall depth.
export const ISO = {
  xx: 0.9,
  xy: 0.19,
  yx: -0.38,
  yy: 0.62,
  originX: 215,
  originY: 88,
  viewWidth: 1084,
  viewHeight: 616,
  wallBack: 44,
  wallPartition: 32,
  wallCorridor: 22,
  wallFrontLip: 12,
  plinthDepth: 22,
};

export function isoPoint(x, y, z = 0) {
  return {
    x: Number((ISO.originX + x * ISO.xx + y * ISO.yx).toFixed(2)),
    y: Number((ISO.originY + x * ISO.xy + y * ISO.yy - z).toFixed(2)),
  };
}

export function isoPoints(vertices) {
  return vertices
    .map(([x, y, z = 0]) => {
      const p = isoPoint(x, y, z);
      return `${p.x},${p.y}`;
    })
    .join(' ');
}

export function isoBoxFaces(x, y, w, h, z0, z1) {
  return {
    top: isoPoints([
      [x, y, z1],
      [x + w, y, z1],
      [x + w, y + h, z1],
      [x, y + h, z1],
    ]),
    // Front face (facing +y)
    front: isoPoints([
      [x, y + h, z0],
      [x + w, y + h, z0],
      [x + w, y + h, z1],
      [x, y + h, z1],
    ]),
    // Right face (facing +x)
    right: isoPoints([
      [x + w, y, z0],
      [x + w, y + h, z0],
      [x + w, y + h, z1],
      [x + w, y, z1],
    ]),
  };
}
