import { memo, useMemo } from 'react';
import { WORLD } from '../floorGeometry';
import { getFloorTextures } from '../floorTextures';

const palette3D = {
  available: {
    floor: '#e6f1e9',
    floorHighlight: '#d2e8d9',
    accent: '#28724f',
    duvet: '#c88d65',
    pillowActive: '#fff8ef',
    pillowIdle: '#f6f2ea',
  },
  occupied: {
    floor: '#f8e9db',
    floorHighlight: '#f4d3b6',
    accent: '#a75218',
    duvet: '#cc682b',
    pillowActive: '#ffd4a3',
    pillowIdle: '#f7f1e8',
  },
  cleaning: {
    floor: '#e6f0f7',
    floorHighlight: '#cde1f0',
    accent: '#27628d',
    duvet: '#5e96be',
    pillowActive: '#e4f2fc',
    pillowIdle: '#f5f8fa',
  },
  maintenance: {
    floor: '#eee6ea',
    floorHighlight: '#dfd0d8',
    accent: '#775362',
    duvet: '#8d7583',
    pillowActive: '#e6dde2',
    pillowIdle: '#f1ecef',
  },
  special: {
    floor: '#e3eaed',
    floorHighlight: '#cfdbe0',
    accent: '#546870',
    duvet: '#7a9ba8',
    pillowActive: '#eef3f5',
    pillowIdle: '#eef3f5',
  },
};

function isBoilerRoom(room) {
  return /termotanque/i.test(room.uso_interno || '') || room.numero === 4;
}

function Bed3D({ x, z, w, d, pillows, activePillows, duvetColor, pillowActiveColor, headboardAtBottom, lampLit }) {
  const frameH = 0.24;
  const mattressH = 0.22;
  const headH = 0.88;
  const headD = 0.1;
  const headZ = headboardAtBottom ? z + d / 2 - headD / 2 : z - d / 2 + headD / 2;
  const pillowD = 0.34;
  const pillowZ = headboardAtBottom ? headZ - headD / 2 - pillowD / 2 - 0.06 : headZ + headD / 2 + pillowD / 2 + 0.06;
  const duvetD = d * 0.62;
  const duvetZ = headboardAtBottom ? z - d / 2 + duvetD / 2 + 0.04 : z + d / 2 - duvetD / 2 - 0.04;
  const gap = 0.07;
  const pillowW = (w - 0.18 - gap * (pillows - 1)) / pillows;

  return (
    <group>
      {/* Bed wood base */}
      <mesh position={[x, frameH / 2, z]} castShadow receiveShadow>
        <boxGeometry args={[w, frameH, d]} />
        <meshStandardMaterial color="#7d583e" roughness={0.78} />
      </mesh>
      {/* Mattress */}
      <mesh position={[x, frameH + mattressH / 2, z]} castShadow receiveShadow>
        <boxGeometry args={[w - 0.06, mattressH, d - 0.06]} />
        <meshStandardMaterial color="#fffaf2" roughness={0.88} />
      </mesh>
      {/* Headboard */}
      <mesh position={[x, headH / 2, headZ]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.06, headH, headD]} />
        <meshStandardMaterial color="#6e4b34" roughness={0.74} />
      </mesh>
      {/* Duvet */}
      <mesh position={[x, frameH + mattressH + 0.035, duvetZ]} castShadow receiveShadow>
        <boxGeometry args={[w - 0.02, 0.09, duvetD]} />
        <meshStandardMaterial color={duvetColor} roughness={0.85} />
      </mesh>
      {/* Crisp white top sheet fold */}
      <mesh position={[x, frameH + mattressH + 0.085, headboardAtBottom ? duvetZ + duvetD / 2 - 0.09 : duvetZ - duvetD / 2 + 0.09]}>
        <boxGeometry args={[w - 0.01, 0.025, 0.16]} />
        <meshStandardMaterial color="#fffcf7" roughness={0.9} />
      </mesh>
      {/* Pillows */}
      {Array.from({ length: pillows }, (_, idx) => {
        const px = x - (w - 0.18) / 2 + pillowW / 2 + idx * (pillowW + gap);
        const lit = idx < activePillows;
        return (
          <mesh key={idx} position={[px, frameH + mattressH + 0.06, pillowZ]} castShadow>
            <boxGeometry args={[pillowW, 0.11, pillowD]} />
            <meshStandardMaterial
              color={lit ? pillowActiveColor : '#f7f3ec'}
              roughness={0.88}
              emissive={lit && lampLit ? '#d97834' : '#000000'}
              emissiveIntensity={lit && lampLit ? 0.12 : 0}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function Nightstand3D({ x, z, lampLit }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.48, 0.36]} />
        <meshStandardMaterial color="#8c6448" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.54, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.06, 0.14, 10]} />
        <meshStandardMaterial color="#594a3f" roughness={0.5} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.68, 0]}>
        <cylinderGeometry args={[0.09, 0.13, 0.18, 12]} />
        <meshStandardMaterial
          color={lampLit ? '#fff1c2' : '#f4eee4'}
          emissive={lampLit ? '#ff9d3b' : '#000000'}
          emissiveIntensity={lampLit ? 0.95 : 0}
          roughness={0.6}
        />
      </mesh>
    </group>
  );
}

function Bath3D({ rect, roomBox, bathTile }) {
  const s = WORLD.pxPerMeter;
  const bw = rect.w / s;
  const bd = rect.h / s;
  const lx = (rect.x + rect.w / 2 - roomBox.centerPlan.x) / s;
  const lz = (rect.y + rect.h / 2 - roomBox.centerPlan.y) / s;
  const isBottom = roomBox.row === 'bottom';
  const isRight = roomBox.bathSide === 'right';
  const wallH = 1.62;
  const wallT = 0.09;

  // Interior partition walls of the bathroom (separating bath from bedroom, leaving a doorway opening)
  const sideWallX = isRight ? -bw / 2 : bw / 2;
  const frontWallZ = isBottom ? -bd / 2 : bd / 2;
  const doorGap = 0.56;
  const frontWallW = Math.max(0.2, bw - doorGap);
  const frontWallX = isRight ? (bw - frontWallW) / 2 : -(bw - frontWallW) / 2;

  const showerX = isRight ? bw / 2 - 0.34 : -bw / 2 + 0.34;
  const showerZ = isBottom ? bd / 2 - 0.34 : -bd / 2 + 0.34;
  const vanityX = isRight ? -bw / 2 + 0.28 : bw / 2 - 0.28;
  const vanityZ = isBottom ? -bd / 2 + 0.28 : bd / 2 - 0.28;
  const toiletZ = isBottom ? bd / 2 - 0.28 : -bd / 2 + 0.28;

  return (
    <group position={[lx, 0, lz]}>
      {/* Porcelain tile floor */}
      <mesh position={[0, 0.025, 0]} receiveShadow>
        <boxGeometry args={[bw, 0.05, bd]} />
        <meshStandardMaterial map={bathTile} color="#f5f8f8" roughness={0.55} />
      </mesh>
      {/* Partition side wall */}
      <mesh position={[sideWallX, wallH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[wallT, wallH, bd]} />
        <meshStandardMaterial color="#f4eee5" roughness={0.86} />
      </mesh>
      {/* Partition front wall with doorway opening */}
      <mesh position={[frontWallX, wallH / 2, frontWallZ]} castShadow receiveShadow>
        <boxGeometry args={[frontWallW, wallH, wallT]} />
        <meshStandardMaterial color="#f4eee5" roughness={0.86} />
      </mesh>
      {/* Shower tray */}
      <mesh position={[showerX, 0.075, showerZ]} receiveShadow>
        <boxGeometry args={[0.56, 0.08, 0.56]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      {/* Glass shower screen */}
      <mesh position={[showerX + (isRight ? -0.28 : 0.28), 0.72, showerZ]}>
        <boxGeometry args={[0.03, 1.25, 0.54]} />
        <meshStandardMaterial color="#bfe0ec" transparent opacity={0.42} roughness={0.15} />
      </mesh>
      {/* Vanity sink */}
      <mesh position={[vanityX, 0.38, vanityZ]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.68, 0.36]} />
        <meshStandardMaterial color="#faf8f5" roughness={0.4} />
      </mesh>
      {/* Toilet */}
      <group position={[vanityX, 0, toiletZ]}>
        <mesh position={[0, 0.2, 0]} castShadow>
          <cylinderGeometry args={[0.14, 0.12, 0.34, 12]} />
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.44, isBottom ? 0.11 : -0.11]} castShadow>
          <boxGeometry args={[0.26, 0.34, 0.14]} />
          <meshStandardMaterial color="#ffffff" roughness={0.32} />
        </mesh>
      </group>
    </group>
  );
}

function SpecialInterior3D({ room, rw, rd, isBottom }) {
  const zBase = isBottom ? rd * 0.16 : -rd * 0.16;
  if (isBoilerRoom(room)) {
    return (
      <group position={[0, 0, zBase]}>
        {/* Two vertical industrial water heaters */}
        <mesh position={[-rw * 0.18, 0.85, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.36, 0.36, 1.65, 20]} />
          <meshStandardMaterial color="#c9d7de" roughness={0.38} metalness={0.32} />
        </mesh>
        <mesh position={[-rw * 0.18, 1.72, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.12, 12]} />
          <meshStandardMaterial color="#c7592d" roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh position={[rw * 0.2, 0.72, 0.1]} castShadow receiveShadow>
          <cylinderGeometry args={[0.3, 0.3, 1.4, 20]} />
          <meshStandardMaterial color="#d7e3e8" roughness={0.38} metalness={0.32} />
        </mesh>
        <mesh position={[rw * 0.2, 1.46, 0.1]}>
          <cylinderGeometry args={[0.08, 0.08, 0.12, 12]} />
          <meshStandardMaterial color="#268db1" roughness={0.4} metalness={0.3} />
        </mesh>
        {/* Hot & cold horizontal manifold pipes */}
        <mesh position={[0, 1.56, -0.45]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.035, 0.035, rw * 0.76, 8]} />
          <meshStandardMaterial color="#c7592d" roughness={0.35} metalness={0.45} />
        </mesh>
        <mesh position={[0, 1.38, -0.45]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.035, 0.035, rw * 0.76, 8]} />
          <meshStandardMaterial color="#268db1" roughness={0.35} metalness={0.45} />
        </mesh>
      </group>
    );
  }

  // Almacén: industrial metal shelving + neatly stacked supply boxes & linens
  return (
    <group position={[0, 0, zBase]}>
      {[-rw * 0.22, rw * 0.22].map((sx, idx) => (
        <group key={idx} position={[sx, 0, 0]}>
          <mesh position={[0, 0.68, 0]} castShadow receiveShadow>
            <boxGeometry args={[rw * 0.34, 1.32, 0.85]} />
            <meshStandardMaterial color="#6e8692" roughness={0.62} metalness={0.22} />
          </mesh>
          <mesh position={[-0.08, 1.5, -0.14]} castShadow>
            <boxGeometry args={[0.42, 0.32, 0.36]} />
            <meshStandardMaterial color="#d8bc94" roughness={0.85} />
          </mesh>
          <mesh position={[0.14, 1.47, 0.16]} castShadow>
            <boxGeometry args={[0.32, 0.26, 0.32]} />
            <meshStandardMaterial color="#f5efe6" roughness={0.88} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function StatusCue3D({ status, x, z }) {
  if (status === 'cleaning') {
    // Crisp linen stack & housekeeping caddy
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 0.2, 0]} castShadow>
          <boxGeometry args={[0.42, 0.34, 0.34]} />
          <meshStandardMaterial color="#3c7aa6" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[0.34, 0.12, 0.28]} />
          <meshStandardMaterial color="#eef6fb" roughness={0.9} />
        </mesh>
      </group>
    );
  }
  if (status === 'maintenance') {
    // Clean architectural safety cone
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[0.34, 0.06, 0.34]} />
          <meshStandardMaterial color="#6c4d5a" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.28, 0]} castShadow>
          <coneGeometry args={[0.13, 0.46, 12]} />
          <meshStandardMaterial color="#d97a2b" roughness={0.55} />
        </mesh>
      </group>
    );
  }
  return null;
}

function CorridorWallWithDoor3D({ box, rw, rd }) {
  const s = WORLD.pxPerMeter;
  const isTop = box.row === 'top';
  const wallZ = isTop ? rd / 2 : -rd / 2;
  const wallH = WORLD.corridorWallHeight;
  const wallT = 0.11;

  const localDoorX = (box.doorX - box.centerPlan.x) / s;
  const doorW = box.doorWidth / s;
  const leftEnd = localDoorX - doorW / 2;
  const rightStart = localDoorX + doorW / 2;
  const leftW = Math.max(0, leftEnd - (-rw / 2));
  const rightW = Math.max(0, rw / 2 - rightStart);

  const hingeX = box.doorSide === 'right' ? rightStart : leftEnd;
  // Right-hand rule around +Y: top row swings toward -Z, bottom row toward +Z (always inward into the room)
  const swingAngle = (isTop ? 1 : -1) * (box.doorSide === 'right' ? -0.58 : 0.58);
  const leafOffset = box.doorSide === 'right' ? -doorW / 2 : doorW / 2;

  return (
    <group>
      {leftW > 0.04 && (
        <group>
          <mesh position={[-rw / 2 + leftW / 2, wallH / 2, wallZ]} castShadow receiveShadow>
            <boxGeometry args={[leftW, wallH, wallT]} />
            <meshStandardMaterial color="#f6efe5" roughness={0.86} />
          </mesh>
          <mesh position={[-rw / 2 + leftW / 2, wallH + 0.015, wallZ]}>
            <boxGeometry args={[leftW + 0.01, 0.03, wallT + 0.01]} />
            <meshStandardMaterial color="#c4b59f" roughness={0.78} />
          </mesh>
        </group>
      )}
      {rightW > 0.04 && (
        <group>
          <mesh position={[rightStart + rightW / 2, wallH / 2, wallZ]} castShadow receiveShadow>
            <boxGeometry args={[rightW, wallH, wallT]} />
            <meshStandardMaterial color="#f6efe5" roughness={0.86} />
          </mesh>
          <mesh position={[rightStart + rightW / 2, wallH + 0.015, wallZ]}>
            <boxGeometry args={[rightW + 0.01, 0.03, wallT + 0.01]} />
            <meshStandardMaterial color="#c4b59f" roughness={0.78} />
          </mesh>
        </group>
      )}
      {/* Door threshold */}
      <mesh position={[localDoorX, 0.02, wallZ]}>
        <boxGeometry args={[doorW, 0.04, 0.14]} />
        <meshStandardMaterial color="#9c7250" roughness={0.75} />
      </mesh>
      {/* Ajar wooden door leaf swinging inside the room */}
      <group position={[hingeX, 0, wallZ]} rotation={[0, swingAngle, 0]}>
        <mesh position={[leafOffset, 0.84, 0]} castShadow>
          <boxGeometry args={[doorW * 0.92, 1.68, 0.045]} />
          <meshStandardMaterial color="#9c6c49" roughness={0.68} />
        </mesh>
      </group>
    </group>
  );
}

function RoomWindow3D({ box, rd }) {
  if (!box.windowRect) return null;
  const s = WORLD.pxPerMeter;
  const isTop = box.row === 'top';
  const wx = (box.windowRect.x + box.windowRect.w / 2 - box.centerPlan.x) / s;
  const ww = box.windowRect.w / s;
  const wz = isTop ? -rd / 2 - 0.02 : rd / 2 + 0.02;
  const winH = isTop ? 1.1 : 0.34;
  const winY = isTop ? 1.48 : 0.56;

  return (
    <group position={[wx, winY, wz]}>
      <mesh>
        <boxGeometry args={[ww, winH, 0.14]} />
        <meshStandardMaterial color="#586970" roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh>
        <boxGeometry args={[ww - 0.08, winH - 0.08, 0.16]} />
        <meshStandardMaterial color="#b9dce9" roughness={0.18} metalness={0.1} transparent opacity={0.82} />
      </mesh>
      <mesh>
        <boxGeometry args={[0.045, winH - 0.04, 0.17]} />
        <meshStandardMaterial color="#f5f1e9" roughness={0.6} />
      </mesh>
    </group>
  );
}

function Room3DInner({
  box,
  status,
  selected,
  highlighted,
  hovered,
  dimmed,
  onSelect,
  onHover,
  onUnhover,
}) {
  const textures = useMemo(() => getFloorTextures(), []);
  const { room, row, worldCenter, worldSize, hasBath, bathRect, bathSide, bedroomRect } = box;
  const rw = worldSize.w;
  const rd = worldSize.d;
  const isBottom = row === 'bottom';
  const isSpecial = status === 'special';
  const colors = palette3D[status] || palette3D.available;
  const s = WORLD.pxPerMeter;

  const floorColor = selected
    ? '#ffe2c7'
    : hovered
      ? '#fff0de'
      : highlighted
        ? colors.floorHighlight
        : dimmed
          ? '#eceae4'
          : colors.floor;

  const guests = Math.max(0, room.cantidad_huespedes || 0);
  const capacity = Math.max(1, room.capacidad || 2);
  const isLarge = room.tipo === 'grande' || capacity >= 3;
  const lampLit = status === 'occupied' && guests > 0;

  const bedAreaCenterX = (bedroomRect.x + bedroomRect.w / 2 - box.centerPlan.x) / s;
  const bedAreaW = bedroomRect.w / s;
  const bedZ = isBottom ? rd / 2 - 0.92 : -rd / 2 + 0.92;
  const bedD = 1.48;
  const lampZ = isBottom ? bedZ + bedD / 2 - 0.24 : bedZ - bedD / 2 + 0.24;

  const ringColor = selected ? '#b8430c' : hovered ? '#d96426' : highlighted ? colors.accent : null;
  const accentZ = isBottom ? rd / 2 - 0.14 : -rd / 2 + 0.14;

  return (
    <group
      position={[worldCenter.x, 0, worldCenter.z]}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(room);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHover(room);
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        document.body.style.cursor = '';
        onUnhover(room);
      }}
    >
      {/* Room floor slab */}
      <mesh position={[0, 0.01, 0]} receiveShadow>
        <boxGeometry args={[rw - 0.06, 0.02, rd - 0.06]} />
        <meshStandardMaterial
          map={isSpecial ? textures.utilityFloor : textures.woodFloor}
          color={floorColor}
          roughness={isSpecial ? 0.72 : 0.78}
        />
      </mesh>

      {/* Status color edge bar */}
      <mesh position={[0, 0.032, accentZ]}>
        <boxGeometry args={[rw - 0.22, 0.024, 0.12]} />
        <meshStandardMaterial color={colors.accent} roughness={0.6} opacity={dimmed ? 0.45 : 1} transparent={dimmed} />
      </mesh>

      {/* Selection / hover / filter highlight frame */}
      {ringColor && (
        <group position={[0, 0.045, 0]}>
          <mesh position={[0, 0, -rd / 2 + 0.1]}>
            <boxGeometry args={[rw - 0.14, 0.03, 0.075]} />
            <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={selected ? 0.35 : 0.15} />
          </mesh>
          <mesh position={[0, 0, rd / 2 - 0.1]}>
            <boxGeometry args={[rw - 0.14, 0.03, 0.075]} />
            <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={selected ? 0.35 : 0.15} />
          </mesh>
          <mesh position={[-rw / 2 + 0.1, 0, 0]}>
            <boxGeometry args={[0.075, 0.03, rd - 0.14]} />
            <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={selected ? 0.35 : 0.15} />
          </mesh>
          <mesh position={[rw / 2 - 0.1, 0, 0]}>
            <boxGeometry args={[0.075, 0.03, rd - 0.14]} />
            <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={selected ? 0.35 : 0.15} />
          </mesh>
        </group>
      )}

      {/* Corridor wall with doorway & ajar wooden door */}
      <CorridorWallWithDoor3D box={box} rw={rw} rd={rd} />

      {/* Exterior window glazing */}
      <RoomWindow3D box={box} rd={rd} />

      {/* Interior architecture & furniture */}
      {isSpecial ? (
        <SpecialInterior3D room={room} rw={rw} rd={rd} isBottom={isBottom} />
      ) : (
        <>
          {hasBath && bathRect && <Bath3D rect={bathRect} roomBox={box} bathTile={textures.bathTile} />}
          {isLarge ? (
            capacity >= 4 ? (
              <>
                <Bed3D
                  x={bedAreaCenterX - bedAreaW * 0.27}
                  z={bedZ}
                  w={Math.min(1.06, bedAreaW * 0.4)}
                  d={bedD}
                  pillows={2}
                  activePillows={Math.max(0, Math.min(2, guests - 2))}
                  duvetColor={colors.duvet}
                  pillowActiveColor={colors.pillowActive}
                  headboardAtBottom={isBottom}
                  lampLit={lampLit}
                />
                <Nightstand3D x={bedAreaCenterX} z={lampZ} lampLit={lampLit} />
                <Bed3D
                  x={bedAreaCenterX + bedAreaW * 0.27}
                  z={bedZ}
                  w={Math.min(1.06, bedAreaW * 0.4)}
                  d={bedD}
                  pillows={2}
                  activePillows={Math.min(2, guests)}
                  duvetColor={colors.duvet}
                  pillowActiveColor={colors.pillowActive}
                  headboardAtBottom={isBottom}
                  lampLit={lampLit}
                />
              </>
            ) : (
              <>
                <Bed3D
                  x={bedAreaCenterX - bedAreaW * 0.28}
                  z={bedZ}
                  w={Math.min(0.84, bedAreaW * 0.34)}
                  d={bedD - 0.08}
                  pillows={1}
                  activePillows={Math.max(0, Math.min(1, guests - 2))}
                  duvetColor={colors.duvet}
                  pillowActiveColor={colors.pillowActive}
                  headboardAtBottom={isBottom}
                  lampLit={lampLit}
                />
                <Bed3D
                  x={bedAreaCenterX + bedAreaW * 0.18}
                  z={bedZ}
                  w={Math.min(1.12, bedAreaW * 0.46)}
                  d={bedD}
                  pillows={2}
                  activePillows={Math.min(2, guests)}
                  duvetColor={colors.duvet}
                  pillowActiveColor={colors.pillowActive}
                  headboardAtBottom={isBottom}
                  lampLit={lampLit}
                />
              </>
            )
          ) : (
            <>
              <Nightstand3D
                x={bathSide === 'left' ? bedAreaCenterX - bedAreaW * 0.34 : bedAreaCenterX + bedAreaW * 0.34}
                z={lampZ}
                lampLit={lampLit}
              />
              <Bed3D
                x={bathSide === 'left' ? bedAreaCenterX + 0.18 : bedAreaCenterX - 0.18}
                z={bedZ}
                w={Math.min(1.22, Math.max(0.92, bedAreaW - 0.56))}
                d={bedD}
                pillows={Math.min(2, capacity)}
                activePillows={Math.min(2, guests)}
                duvetColor={colors.duvet}
                pillowActiveColor={colors.pillowActive}
                headboardAtBottom={isBottom}
                lampLit={lampLit}
              />
            </>
          )}
          <StatusCue3D
            status={status}
            x={bathSide === 'left' ? rw * 0.22 : -rw * 0.22}
            z={isBottom ? -rd * 0.18 : rd * 0.18}
          />
        </>
      )}
    </group>
  );
}

const Room3D = memo(Room3DInner);
export default Room3D;
