import { memo, useMemo } from 'react';
import { BUILDING, planToWorld, WORLD } from '../floorGeometry';
import { getFloorLabelTexture, getFloorTextures } from '../floorTextures';

function rectCenterWorld(x, y, w, h, elevation = 0) {
  const c = planToWorld(x + w / 2, y + h / 2, elevation);
  return {
    x: c.x,
    y: c.y,
    z: c.z,
    w: w / WORLD.pxPerMeter,
    d: h / WORLD.pxPerMeter,
  };
}

// Architectural cutaway wall with crisp darker studio cut-cap on top so walls read sharply from every angle.
function CutWall({ position, size, rotation, color = '#f6efe5', capColor = '#bfb09a' }) {
  const [w, h, d] = size;
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} roughness={0.86} />
      </mesh>
      <mesh position={[0, h / 2 + 0.015, 0]}>
        <boxGeometry args={[w + 0.01, 0.03, d + 0.01]} />
        <meshStandardMaterial color={capColor} roughness={0.76} />
      </mesh>
    </group>
  );
}

function FloorDecalLabel({ text, planX, planY, widthMeters = 2.4, heightMeters = 0.56, y = 0.045, color }) {
  const texture = useMemo(() => getFloorLabelTexture(text, { color }), [text, color]);
  const pos = planToWorld(planX, planY, y);
  return (
    <mesh position={[pos.x, pos.y, pos.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[widthMeters, heightMeters]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

function Staircase3D({ area, steps = 10, isUpper = false }) {
  const r = rectCenterWorld(area.x, area.y, area.w, area.h, 0);
  const stepD = r.d / steps;
  const maxStepH = isUpper ? 0.45 : WORLD.innerWallHeight * 0.88;
  return (
    <group position={[r.x, 0, r.z]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[r.w, 0.04, r.d]} />
        <meshStandardMaterial color="#d4dee2" roughness={0.75} />
      </mesh>
      {!isUpper ? (
        Array.from({ length: steps }, (_, idx) => {
          const stepH = ((idx + 1) / steps) * maxStepH;
          const sz = r.d / 2 - stepD * (idx + 0.5);
          return (
            <mesh key={idx} position={[0, stepH / 2, sz]} castShadow receiveShadow>
              <boxGeometry args={[r.w - 0.14, stepH, stepD * 0.96]} />
              <meshStandardMaterial color={idx % 2 === 0 ? '#cad7dc' : '#b8c9d0'} roughness={0.72} />
            </mesh>
          );
        })
      ) : (
        <>
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[r.w - 0.24, 0.04, r.d - 0.24]} />
            <meshStandardMaterial color="#8fa1a8" roughness={0.85} />
          </mesh>
          <mesh position={[r.w / 2 - 0.08, 0.5, 0]} castShadow>
            <boxGeometry args={[0.06, 0.96, r.d - 0.16]} />
            <meshStandardMaterial color="#425861" roughness={0.5} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.92, r.d / 2 - 0.08]} castShadow>
            <boxGeometry args={[r.w - 0.14, 0.07, 0.07]} />
            <meshStandardMaterial color="#425861" roughness={0.5} metalness={0.35} />
          </mesh>
        </>
      )}
    </group>
  );
}

function Planter3D({ planX, planY }) {
  const p = planToWorld(planX, planY, 0);
  return (
    <group position={[p.x, 0, p.z]}>
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.62, 0.4, 0.52]} />
        <meshStandardMaterial color="#9e7452" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <dodecahedronGeometry args={[0.35, 0]} />
        <meshStandardMaterial color="#4f7f57" roughness={0.88} />
      </mesh>
    </group>
  );
}

function PlantaBajaCommon3D({ common, textures, showSingleStoryTerrace }) {
  const wallH = WORLD.wallHeight;
  const innerH = WORLD.innerWallHeight;
  const lipH = WORLD.frontCutawayHeight;
  const wt = 0.14;
  const left = common.leftExtent;
  const byKind = Object.fromEntries(common.areas.map((area) => [area.kind, area]));
  const comedor = byKind.dining;
  const cocina = byKind.kitchen;
  const servicio = byKind.service;
  const escalera = byKind.stairs;
  const oficina = byKind.office;
  const recepcion = byKind.reception;
  const patioSpec = common.patio;
  const entrance = common.entrance;

  const pbSlab = rectCenterWorld(-left, 0, left, BUILDING.height, -WORLD.slabThickness / 2);
  const pbFloor = rectCenterWorld(-left, 0, left, BUILDING.height, 0.01);
  const patio = rectCenterWorld(patioSpec.x, patioSpec.y, patioSpec.w, patioSpec.h, -0.02);
  const rightExit = rectCenterWorld(
    patioSpec.rightExit.x,
    patioSpec.rightExit.y,
    patioSpec.rightExit.w,
    patioSpec.rightExit.h,
    -0.02,
  );

  // Angled dividing wall derived directly from geometry.common.angledDivider
  const [fromX, fromY] = common.angledDivider.from;
  const [toX, toY] = common.angledDivider.to;
  const wStart = planToWorld(fromX, fromY, innerH / 2);
  const wEnd = planToWorld(toX, toY, innerH / 2);
  const dx = wEnd.x - wStart.x;
  const dz = wEnd.z - wStart.z;
  const angledLen = Math.hypot(dx, dz);
  const angledRot = -Math.atan2(dz, dx) + Math.PI / 2;

  const receptionDesk = planToWorld(recepcion.x + recepcion.w * 0.41, recepcion.y + recepcion.h * 0.38, 0);
  const comedorTable1 = planToWorld(comedor.x + comedor.w * 0.41, comedor.y + comedor.h * 0.36, 0);
  const comedorTable2 = planToWorld(comedor.x + comedor.w * 0.49, comedor.y + comedor.h * 0.72, 0);
  const cocinaCounter = planToWorld(cocina.x + cocina.w * 0.52, cocina.y + 62, 0);
  const officeDesk = planToWorld(oficina.x + oficina.w * 0.5, oficina.y + oficina.h * 0.45, 0);

  const northLeft = rectCenterWorld(-left, 0, left, 8, wallH / 2);
  const westWallTop = rectCenterWorld(-left, 0, 8, entrance.yStart, innerH / 2);
  const westWallBot = rectCenterWorld(-left, entrance.yEnd, 8, BUILDING.height - entrance.yEnd, lipH / 2);
  const southLeft = rectCenterWorld(-left, BUILDING.height - 6, left, 8, lipH / 2);
  const kitchenDiv = rectCenterWorld(servicio.x, 0, 6, servicio.h, innerH / 2);
  const serviceDiv = rectCenterWorld(escalera.x, 0, 6, servicio.h, innerH / 2);
  const officeLeft = rectCenterWorld(oficina.x, 0, 6, oficina.h, innerH / 2);
  const officeFront = rectCenterWorld(oficina.x, oficina.h, oficina.w * 0.65, 6, innerH / 2);
  const comedorSouth = rectCenterWorld(comedor.x, comedor.h, comedor.w, 6, innerH / 2);
  const serviceSouth = rectCenterWorld(servicio.x, servicio.h, servicio.w, 6, innerH / 2);
  const terraceLeft = rectCenterWorld(-left, 0, left - BUILDING.paLeftExtent, BUILDING.height, wallH + 0.08);
  const entranceDoor = planToWorld(entrance.x, (entrance.yStart + entrance.yEnd) / 2, 0.95);
  const entranceSpan = (entrance.yEnd - entrance.yStart) / WORLD.pxPerMeter;

  return (
    <group>
      <mesh position={[pbSlab.x, pbSlab.y, pbSlab.z]} receiveShadow>
        <boxGeometry args={[pbSlab.w, WORLD.slabThickness, pbSlab.d]} />
        <meshStandardMaterial color="#6e5c4a" roughness={0.88} />
      </mesh>
      <mesh position={[pbFloor.x, pbFloor.y, pbFloor.z]} receiveShadow>
        <boxGeometry args={[pbFloor.w, 0.02, pbFloor.d]} />
        <meshStandardMaterial map={textures.commonTile} color="#f3ece0" roughness={0.78} />
      </mesh>

      <CutWall position={[northLeft.x, northLeft.y, northLeft.z]} size={[northLeft.w, wallH, wt]} />
      <CutWall position={[westWallTop.x, westWallTop.y, westWallTop.z]} size={[wt, innerH, westWallTop.d]} />
      <CutWall position={[westWallBot.x, westWallBot.y, westWallBot.z]} size={[wt, lipH, westWallBot.d]} />
      <mesh position={[entranceDoor.x, entranceDoor.y, entranceDoor.z]}>
        <boxGeometry args={[0.1, 1.85, entranceSpan]} />
        <meshStandardMaterial color="#a6d1e0" transparent opacity={0.58} roughness={0.18} />
      </mesh>
      <CutWall position={[southLeft.x, southLeft.y, southLeft.z]} size={[southLeft.w, lipH, wt]} />

      <CutWall
        position={[(wStart.x + wEnd.x) / 2, innerH / 2, (wStart.z + wEnd.z) / 2]}
        rotation={[0, angledRot, 0]}
        size={[0.11, innerH, angledLen]}
      />
      <CutWall position={[comedorSouth.x, comedorSouth.y, comedorSouth.z]} size={[comedorSouth.w, innerH, 0.1]} />
      <CutWall position={[kitchenDiv.x, kitchenDiv.y, kitchenDiv.z]} size={[0.1, innerH, kitchenDiv.d]} />
      <CutWall position={[serviceDiv.x, serviceDiv.y, serviceDiv.z]} size={[0.1, innerH, serviceDiv.d]} />
      <CutWall position={[serviceSouth.x, serviceSouth.y, serviceSouth.z]} size={[serviceSouth.w, innerH, 0.1]} />
      <CutWall position={[officeLeft.x, officeLeft.y, officeLeft.z]} size={[0.1, innerH, officeLeft.d]} />
      <CutWall position={[officeFront.x, officeFront.y, officeFront.z]} size={[officeFront.w, innerH, 0.1]} />

      <Staircase3D area={escalera} steps={10} />

      {[comedorTable1, comedorTable2].map((pos, idx) => (
        <group key={idx} position={[pos.x, 0, pos.z]}>
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.22, 0.08, 0.78]} />
            <meshStandardMaterial color="#9c704f" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <boxGeometry args={[0.2, 0.42, 0.2]} />
            <meshStandardMaterial color="#5c4738" roughness={0.8} />
          </mesh>
          {[-0.4, 0.4].map((cx) => (
            <group key={cx}>
              <mesh position={[cx, 0.24, -0.52]} castShadow>
                <boxGeometry args={[0.28, 0.42, 0.28]} />
                <meshStandardMaterial color="#c48f65" roughness={0.78} />
              </mesh>
              <mesh position={[cx, 0.24, 0.52]} castShadow>
                <boxGeometry args={[0.28, 0.42, 0.28]} />
                <meshStandardMaterial color="#c48f65" roughness={0.78} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      <mesh position={[cocinaCounter.x, 0.45, cocinaCounter.z]} castShadow receiveShadow>
        <boxGeometry args={[1.45, 0.88, 0.58]} />
        <meshStandardMaterial color="#cfd6d8" roughness={0.5} metalness={0.2} />
      </mesh>

      <group position={[receptionDesk.x, 0, receptionDesk.z]}>
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.95, 1.04, 0.56]} />
          <meshStandardMaterial color="#8c5c3b" roughness={0.68} />
        </mesh>
        <mesh position={[0, 1.06, 0]}>
          <boxGeometry args={[2.02, 0.06, 0.64]} />
          <meshStandardMaterial color="#f5ecdf" roughness={0.55} />
        </mesh>
        <mesh position={[0.2, 1.24, -0.04]} castShadow>
          <boxGeometry args={[0.42, 0.3, 0.06]} />
          <meshStandardMaterial color="#27363b" roughness={0.4} />
        </mesh>
      </group>

      <mesh position={[officeDesk.x, 0.38, officeDesk.z]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.76, 0.52]} />
        <meshStandardMaterial color="#9e7454" roughness={0.74} />
      </mesh>

      <mesh position={[patio.x, -WORLD.slabThickness / 2, patio.z]} receiveShadow>
        <boxGeometry args={[patio.w, WORLD.slabThickness, patio.d]} />
        <meshStandardMaterial color="#756b5e" roughness={0.9} />
      </mesh>
      <mesh position={[patio.x, 0.005, patio.z]} receiveShadow>
        <boxGeometry args={[patio.w, 0.02, patio.d]} />
        <meshStandardMaterial map={textures.patioStone} color="#ebe5d8" roughness={0.88} />
      </mesh>
      <mesh position={[rightExit.x, -WORLD.slabThickness / 2, rightExit.z]} receiveShadow>
        <boxGeometry args={[rightExit.w, WORLD.slabThickness, rightExit.d]} />
        <meshStandardMaterial color="#756b5e" roughness={0.9} />
      </mesh>
      <mesh position={[rightExit.x, 0.005, rightExit.z]} receiveShadow>
        <boxGeometry args={[rightExit.w, 0.02, rightExit.d]} />
        <meshStandardMaterial map={textures.patioStone} color="#ebe5d8" roughness={0.88} />
      </mesh>
      <mesh position={[patio.x, 0.22, patio.z + patio.d / 2 - 0.07]} castShadow receiveShadow>
        <boxGeometry args={[patio.w, 0.44, 0.14]} />
        <meshStandardMaterial color="#d8cec0" roughness={0.88} />
      </mesh>

      {patioSpec.planters.map(([px, py], idx) => (
        <Planter3D key={idx} planX={px} planY={py} />
      ))}

      {showSingleStoryTerrace && (
        <mesh position={[terraceLeft.x, terraceLeft.y, terraceLeft.z]} receiveShadow>
          <boxGeometry args={[terraceLeft.w, 0.14, terraceLeft.d]} />
          <meshStandardMaterial color="#ded2c0" transparent opacity={0.44} roughness={0.88} />
        </mesh>
      )}

      <FloorDecalLabel text={comedor.label} planX={comedor.x + comedor.w * 0.45} planY={comedor.y + comedor.h - 24} widthMeters={2.1} heightMeters={0.5} />
      <FloorDecalLabel text={cocina.label} planX={cocina.x + cocina.w * 0.54} planY={cocina.y + cocina.h - 38} widthMeters={1.35} heightMeters={0.42} />
      <FloorDecalLabel text={recepcion.label} planX={recepcion.x + recepcion.w * 0.45} planY={recepcion.y + recepcion.h - 44} widthMeters={2.5} heightMeters={0.56} color="#7c3814" />
      <FloorDecalLabel text={escalera.label} planX={escalera.x + escalera.w * 0.5} planY={escalera.y + escalera.h + 32} widthMeters={1.55} heightMeters={0.44} color="#174953" />
      <FloorDecalLabel text={patioSpec.label} planX={BUILDING.width * 0.5} planY={patioSpec.y + patioSpec.h * 0.5} widthMeters={3.4} heightMeters={0.58} color="#2f5740" />
    </group>
  );
}

function PlantaAltaCommon3D({ common, textures, showGuidePosts }) {
  const wallH = WORLD.wallHeight;
  const innerH = WORLD.innerWallHeight;
  const lipH = WORLD.frontCutawayHeight;
  const wt = 0.14;
  const left = common.leftExtent;
  const byKind = Object.fromEntries(common.areas.map((area) => [area.kind, area]));
  const escalera = byKind.stairs;
  const pool = byKind.pool;

  const paSlab = rectCenterWorld(-left, 0, left, BUILDING.height, -WORLD.slabThickness / 2);
  const paFloor = rectCenterWorld(-left, 0, left, BUILDING.height, 0.01);
  const northLeft = rectCenterWorld(-left, 0, left, 8, wallH / 2);
  const westWall = rectCenterWorld(-left, 0, 8, BUILDING.height, innerH / 2);
  const southBalcony = rectCenterWorld(-left, BUILDING.height - 6, left, 8, lipH / 2);
  const poolTable = planToWorld(pool.x + pool.w * 0.48, pool.y + pool.h * 0.53, 0);

  return (
    <group>
      <mesh position={[paSlab.x, paSlab.y, paSlab.z]} receiveShadow>
        <boxGeometry args={[paSlab.w, WORLD.slabThickness, paSlab.d]} />
        <meshStandardMaterial color="#6e5c4a" roughness={0.88} />
      </mesh>
      <mesh position={[paFloor.x, paFloor.y, paFloor.z]} receiveShadow>
        <boxGeometry args={[paFloor.w, 0.02, paFloor.d]} />
        <meshStandardMaterial map={textures.commonTile} color="#f3ede4" roughness={0.78} />
      </mesh>

      <CutWall position={[northLeft.x, northLeft.y, northLeft.z]} size={[northLeft.w, wallH, wt]} />
      <CutWall position={[westWall.x, westWall.y, westWall.z]} size={[wt, innerH, westWall.d]} />
      <CutWall position={[southBalcony.x, southBalcony.y, southBalcony.z]} size={[southBalcony.w, lipH, wt]} />

      <Staircase3D area={escalera} isUpper />

      <group position={[poolTable.x, 0, poolTable.z]}>
        {[[-0.76, -1.16], [0.76, -1.16], [-0.76, 1.16], [0.76, 1.16]].map(([lx, lz], idx) => (
          <mesh key={idx} position={[lx, 0.36, lz]} castShadow>
            <boxGeometry args={[0.14, 0.72, 0.14]} />
            <meshStandardMaterial color="#5e3e28" roughness={0.7} />
          </mesh>
        ))}
        <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.72, 0.18, 2.58]} />
          <meshStandardMaterial color="#754c30" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.86, 0]} receiveShadow>
          <boxGeometry args={[1.44, 0.03, 2.3]} />
          <meshStandardMaterial color="#27734c" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.91, 0.65]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color="#fffdf8" roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.91, -0.5]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color="#d94f26" roughness={0.25} />
        </mesh>
        <mesh position={[0.11, 0.91, -0.62]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color="#e0b22d" roughness={0.25} />
        </mesh>
        <mesh position={[-0.11, 0.91, -0.62]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color="#2465a6" roughness={0.25} />
        </mesh>
      </group>

      {(() => {
        const rail = rectCenterWorld(common.footprint.x, BUILDING.height + 4, common.footprint.w, 6, 0.56);
        return (
          <group position={[rail.x, 0, rail.z]}>
            <mesh position={[0, 0.45, 0]}>
              <boxGeometry args={[rail.w, 0.72, 0.05]} />
              <meshStandardMaterial color="#bfd9e3" transparent opacity={0.35} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.84, 0]}>
              <boxGeometry args={[rail.w, 0.06, 0.08]} />
              <meshStandardMaterial color="#485d66" roughness={0.5} metalness={0.3} />
            </mesh>
          </group>
        );
      })()}

      {showGuidePosts && [
        [-left + 12, 12],
        [BUILDING.width - 12, 12],
        [-left + 12, BUILDING.height - 12],
        [BUILDING.width - 12, BUILDING.height - 12],
      ].map(([px, py], idx) => {
        const rodH = WORLD.floorExplodedY - WORLD.wallHeight;
        const p = planToWorld(px, py, -WORLD.slabThickness - rodH / 2);
        return (
          <mesh key={idx} position={[p.x, p.y, p.z]}>
            <cylinderGeometry args={[0.04, 0.04, rodH, 8]} />
            <meshStandardMaterial color="#9c8b76" transparent opacity={0.45} roughness={0.7} />
          </mesh>
        );
      })}

      <FloorDecalLabel text={escalera.label} planX={escalera.x + escalera.w * 0.5} planY={escalera.y + escalera.h - 32} widthMeters={1.55} heightMeters={0.44} color="#174953" />
      <FloorDecalLabel text={pool.label} planX={pool.x + pool.w * 0.49} planY={pool.y + pool.h - 30} widthMeters={2.3} heightMeters={0.52} color="#286646" />
    </group>
  );
}

function BuildingShell3DInner({ geometry, floor, showSingleStoryTerrace = false, showGuidePosts = false }) {
  const textures = useMemo(() => getFloorTextures(), []);
  const wallH = WORLD.wallHeight;
  const innerH = WORLD.innerWallHeight;
  const lipH = WORLD.frontCutawayHeight;
  const wt = 0.14;

  const wingSlab = rectCenterWorld(0, 0, BUILDING.width, BUILDING.height, -WORLD.slabThickness / 2);
  const corridor = rectCenterWorld(0, BUILDING.corridorY, BUILDING.width, BUILDING.corridorDepth, 0.015);
  const northWingWall = rectCenterWorld(0, 0, BUILDING.width, 8, wallH / 2);
  const southWingLip = rectCenterWorld(0, BUILDING.height - 6, BUILDING.width, 8, lipH / 2);
  const eastTopWall = rectCenterWorld(BUILDING.width - 6, 0, 8, BUILDING.corridorY, innerH / 2);
  const eastBotWall = rectCenterWorld(BUILDING.width - 6, BUILDING.bottomRowY, 8, BUILDING.rowDepth, innerH / 2);
  const westTopDiv = rectCenterWorld(0, 0, 6, BUILDING.corridorY, innerH / 2);
  const westBotDiv = rectCenterWorld(0, BUILDING.bottomRowY, 6, BUILDING.rowDepth, innerH / 2);

  return (
    <group>
      <mesh position={[wingSlab.x, wingSlab.y, wingSlab.z]} receiveShadow>
        <boxGeometry args={[wingSlab.w, WORLD.slabThickness, wingSlab.d]} />
        <meshStandardMaterial color="#6e5c4a" roughness={0.88} />
      </mesh>

      <mesh position={[corridor.x, corridor.y, corridor.z]} receiveShadow>
        <boxGeometry args={[corridor.w, 0.03, corridor.d]} />
        <meshStandardMaterial map={textures.corridorTile} color="#e5edf0" roughness={0.68} />
      </mesh>
      <FloorDecalLabel
        text={floor === 1 ? 'Pasillo · Planta Baja' : 'Pasillo · Planta Alta'}
        planX={BUILDING.width * 0.5}
        planY={BUILDING.corridorY + BUILDING.corridorDepth * 0.5}
        widthMeters={4.0}
        heightMeters={0.64}
        color="#24424b"
      />

      <CutWall position={[northWingWall.x, northWingWall.y, northWingWall.z]} size={[northWingWall.w, wallH, wt]} />
      <CutWall position={[southWingLip.x, southWingLip.y, southWingLip.z]} size={[southWingLip.w, lipH, wt]} />
      <CutWall position={[eastTopWall.x, eastTopWall.y, eastTopWall.z]} size={[wt, innerH, eastTopWall.d]} />
      <CutWall position={[eastBotWall.x, eastBotWall.y, eastBotWall.z]} size={[wt, innerH, eastBotWall.d]} />
      <CutWall position={[westTopDiv.x, westTopDiv.y, westTopDiv.z]} size={[0.12, innerH, westTopDiv.d]} />
      <CutWall position={[westBotDiv.x, westBotDiv.y, westBotDiv.z]} size={[0.12, innerH, westBotDiv.d]} />

      {geometry.top.slice(1).map((box) => {
        const p = rectCenterWorld(box.x - 2, 0, 5, BUILDING.rowDepth, innerH / 2);
        return <CutWall key={`pt-${box.room.id}`} position={[p.x, p.y, p.z]} size={[0.11, innerH, p.d]} />;
      })}
      {geometry.bottom.slice(1).map((box) => {
        const p = rectCenterWorld(box.x - 2, BUILDING.bottomRowY, 5, BUILDING.rowDepth, innerH / 2);
        return <CutWall key={`pb-${box.room.id}`} position={[p.x, p.y, p.z]} size={[0.11, innerH, p.d]} />;
      })}

      {floor === 1 ? (
        <PlantaBajaCommon3D common={geometry.common} textures={textures} showSingleStoryTerrace={showSingleStoryTerrace} />
      ) : (
        <PlantaAltaCommon3D common={geometry.common} textures={textures} showGuidePosts={showGuidePosts} />
      )}
    </group>
  );
}

const BuildingShell3D = memo(BuildingShell3DInner);
export default BuildingShell3D;
