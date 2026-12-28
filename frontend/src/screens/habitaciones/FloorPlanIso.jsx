import { Fragment } from 'react';
import { formatDate } from '../../utils/dates';
import { BUILDING, ISO, isoBoxFaces, isoPoint, isoPoints } from './floorGeometry';
import { formatRoomAriaLabel, roomMatchesFilter } from './roomSignals';
import { roomName, roomNumber, roomStatus, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

const shortStatus = {
  available: 'Libre',
  occupied: 'Ocup.',
  cleaning: 'Limp.',
  maintenance: 'Mant.',
  special: 'Interno',
};

const paletteIso = {
  available: {
    floor: '#f3f1e7',
    floorTint: '#dcece2',
    accent: '#28724f',
    bedTop: '#cf956c',
    bedFront: '#a66b44',
    bedSide: '#8c5633',
    pillowActive: '#fff7ee',
    badgeBorder: '#a9ccb8',
  },
  occupied: {
    floor: '#faf0e4',
    floorTint: '#f5dac2',
    accent: '#a75218',
    bedTop: '#cf6c30',
    bedFront: '#9c4817',
    bedSide: '#7f3810',
    pillowActive: '#ffdfb8',
    badgeBorder: '#ddb795',
  },
  cleaning: {
    floor: '#eef4f8',
    floorTint: '#d6e7f4',
    accent: '#27628d',
    bedTop: '#649ac1',
    bedFront: '#44789e',
    bedSide: '#325f80',
    pillowActive: '#e6f3fc',
    badgeBorder: '#a8cae0',
  },
  maintenance: {
    floor: '#f3edf0',
    floorTint: '#e3d5dc',
    accent: '#775362',
    bedTop: '#947c89',
    bedFront: '#735b68',
    bedSide: '#5b4551',
    pillowActive: '#e8dfe4',
    badgeBorder: '#c6b3bd',
  },
  special: {
    floor: '#eaeff1',
    floorTint: '#d8e3e7',
    accent: '#546870',
    bedTop: '#7ea1b0',
    bedFront: '#5a7c8a',
    bedSide: '#44626f',
    pillowActive: '#eef4f7',
    badgeBorder: '#b7c6cc',
  },
};

function isBoilerRoom(room) {
  return /termotanque/i.test(room.uso_interno || '') || room.numero === 4;
}

function shortInternalLabel(usoInterno) {
  if (/termotanque/i.test(usoInterno || '')) return 'Termotanque';
  return usoInterno || 'Uso interno';
}

function ExtrudedBox({ x, y, w, h, z0, z1, top, front, side, stroke = 'none', strokeWidth = 0.6 }) {
  const faces = isoBoxFaces(x, y, w, h, z0, z1);
  return (
    <g>
      <polygon points={faces.front} fill={front} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <polygon points={faces.right} fill={side} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <polygon points={faces.top} fill={top} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </g>
  );
}

function BedIso({ x, y, w, h, pillows, activePillows, colors, headboardAtBottom }) {
  const headH = 8;
  const headY = headboardAtBottom ? y + h - headH : y;
  const pillowH = 12;
  const pillowY = headboardAtBottom ? headY - pillowH - 3 : y + headH + 4;
  const duvetY = headboardAtBottom ? y + 3 : pillowY + pillowH + 4;
  const duvetH = Math.max(20, h - headH - pillowH - 12);
  const gap = 3;
  const pillowW = (w - 8 - gap * (pillows - 1)) / pillows;

  const headboard = (
    <ExtrudedBox x={x - 1} y={headY} w={w + 2} h={headH} z0={0} z1={18} top="#9b7052" front="#724f37" side="#5c3e2a" />
  );

  return (
    <g>
      <polygon
        points={isoPoints([[x + 3, y + 4, 0.2], [x + w + 5, y + 4, 0.2], [x + w + 5, y + h + 5, 0.2], [x + 3, y + h + 5, 0.2]])}
        fill="#2c1f14"
        opacity="0.16"
      />
      <ExtrudedBox x={x} y={y} w={w} h={h} z0={0} z1={5} top="#8b6246" front="#6d4b33" side="#573a26" />
      <ExtrudedBox x={x + 1.5} y={y + 1.5} w={w - 3} h={h - 3} z0={5} z1={10} top="#fffaf3" front="#e2d7c7" side="#cbbda9" stroke="#c8b8a4" strokeWidth="0.5" />
      {/* Back headboard sits behind mattress/pillows */}
      {!headboardAtBottom && headboard}
      <ExtrudedBox
        x={x + 1}
        y={duvetY}
        w={w - 2}
        h={duvetH}
        z0={9.5}
        z1={12.5}
        top={colors.bedTop}
        front={colors.bedFront}
        side={colors.bedSide}
      />
      <polygon
        points={isoPoints([
          [x + 1, headboardAtBottom ? duvetY + duvetH - 6 : duvetY, 12.7],
          [x + w - 1, headboardAtBottom ? duvetY + duvetH - 6 : duvetY, 12.7],
          [x + w - 1, headboardAtBottom ? duvetY + duvetH : duvetY + 6, 12.7],
          [x + 1, headboardAtBottom ? duvetY + duvetH : duvetY + 6, 12.7],
        ])}
        fill="#fff8ef"
        opacity="0.78"
      />
      {Array.from({ length: pillows }, (_, idx) => {
        const px = x + 4 + idx * (pillowW + gap);
        const lit = idx < activePillows;
        return (
          <ExtrudedBox
            key={idx}
            x={px}
            y={pillowY}
            w={pillowW}
            h={pillowH}
            z0={10}
            z1={13.5}
            top={lit ? colors.pillowActive : '#fffdf9'}
            front={lit ? '#e5b98e' : '#ddd3c5'}
            side={lit ? '#cc9b6e' : '#c6baa9'}
            stroke={lit ? '#b97845' : '#b8aa97'}
            strokeWidth="0.55"
          />
        );
      })}
      {/* Front headboard (bottom row) sits in front of pillows in painter's order */}
      {headboardAtBottom && headboard}
    </g>
  );
}

function NightstandIso({ x, y, lampLit }) {
  const lampCenter = isoPoint(x + 7.5, y + 7.5, 16);
  return (
    <g>
      <ExtrudedBox x={x} y={y} w={15} h={15} z0={0} z1={11} top="#a67a5b" front="#7b573e" side="#61422e" />
      {lampLit && <circle cx={lampCenter.x} cy={lampCenter.y} r="13" fill="#ff9e3d" opacity="0.28" />}
      <circle
        cx={lampCenter.x}
        cy={lampCenter.y}
        r="4.2"
        fill={lampLit ? '#fff2c4' : '#f4eee5'}
        stroke={lampLit ? '#d46c1f' : '#8d7b6b'}
        strokeWidth="1"
      />
    </g>
  );
}

function BathIso({ x, y, isBottom }) {
  const w = 44;
  const h = 54;
  return (
    <g>
      <polygon
        points={isoPoints([[x, y, 0.4], [x + w, y, 0.4], [x + w, y + h, 0.4], [x, y + h, 0.4]])}
        fill="#e7e4dc"
        stroke="#bfb5a6"
        strokeWidth="0.8"
      />
      <ExtrudedBox x={x + w - 3} y={y} w={3} h={h - 14} z0={0} z1={16} top="#f6f0e6" front="#cbbba6" side="#b2a08b" />
      <ExtrudedBox
        x={x + 4}
        y={isBottom ? y + 32 : y + 4}
        w={17}
        h={18}
        z0={0.4}
        z1={2.5}
        top="#f9f8f5"
        front="#cfd8dc"
        side="#b5c2c7"
      />
      <ExtrudedBox
        x={x + 24}
        y={isBottom ? y + 6 : y + 32}
        w={14}
        h={16}
        z0={0.4}
        z1={9}
        top="#ffffff"
        front="#d5dee2"
        side="#bcc8ce"
      />
    </g>
  );
}

function SpecialInteriorIso({ room, x, y, w, isBottom }) {
  const topY = isBottom ? y + 102 : y + 18;
  if (isBoilerRoom(room)) {
    const p1 = isoPoint(x + w * 0.35, topY + 34, 20);
    const p1Base = isoPoint(x + w * 0.35, topY + 34, 0);
    const p2 = isoPoint(x + w * 0.68, topY + 34, 16);
    const p2Base = isoPoint(x + w * 0.68, topY + 34, 0);
    return (
      <g>
        <ellipse cx={p1Base.x} cy={p1Base.y} rx="16" ry="10" fill="#526c7a" />
        <rect x={p1.x - 16} y={p1.y} width="32" height={p1Base.y - p1.y} fill="#88a3b0" />
        <ellipse cx={p1.x} cy={p1.y} rx="16" ry="10" fill="#dbe6ec" stroke="#4f6a78" strokeWidth="1.1" />
        <circle cx={p1.x} cy={p1.y} r="3.5" fill="#c7592d" />
        <ellipse cx={p2Base.x} cy={p2Base.y} rx="13" ry="8" fill="#526c7a" />
        <rect x={p2.x - 13} y={p2.y} width="26" height={p2Base.y - p2.y} fill="#95aeb9" />
        <ellipse cx={p2.x} cy={p2.y} rx="13" ry="8" fill="#e5eef2" stroke="#4f6a78" strokeWidth="1.1" />
        <circle cx={p2.x} cy={p2.y} r="2.8" fill="#268db1" />
      </g>
    );
  }
  const shelfW = Math.max(38, (w - 30) / 2);
  return (
    <g>
      <ExtrudedBox x={x + 12} y={topY} w={shelfW} h={52} z0={0} z1={16} top="#829ba8" front="#5a7380" side="#445a66" />
      <ExtrudedBox x={x + 16} y={topY + 6} w={shelfW * 0.55} h={16} z0={16} z1={23} top="#e0c7a3" front="#b5966d" side="#91744e" />
      <ExtrudedBox x={x + 18 + shelfW} y={topY} w={shelfW} h={52} z0={0} z1={14} top="#7a93a0" front="#556d7a" side="#3f545f" />
      <ExtrudedBox x={x + 22 + shelfW} y={topY + 24} w={shelfW * 0.58} h={18} z0={14} z1={21} top="#d5b288" front="#aa855c" side="#8a6843" />
    </g>
  );
}

function RoomFurnitureIso({ box, status, colors }) {
  const { room, row, x, y, w, h } = box;
  const isBottom = row === 'bottom';
  if (status === 'special') {
    return <SpecialInteriorIso room={room} x={x} y={y} w={w} isBottom={isBottom} />;
  }

  const guests = Math.max(0, room.cantidad_huespedes || 0);
  const capacity = Math.max(1, room.capacidad || 2);
  const isLarge = room.tipo === 'grande' || capacity >= 3;
  const interiorTop = isBottom ? y + h - 82 : y + 16;
  const bathY = isBottom ? y + h - 68 : y + 14;
  const bedH = 66;
  const lampLit = status === 'occupied' && guests > 0;
  const availLeft = x + 56;
  const availW = w - 66;

  return (
    <g>
      <BathIso x={x + 8} y={bathY} isBottom={isBottom} />
      {isLarge ? (
        capacity >= 4 ? (
          <>
            <BedIso
              x={availLeft + 4}
              y={interiorTop}
              w={Math.min(44, Math.floor((availW - 22) / 2))}
              h={bedH}
              pillows={2}
              activePillows={Math.max(0, Math.min(2, guests - 2))}
              colors={colors}
              headboardAtBottom={isBottom}
            />
            <NightstandIso x={availLeft + availW / 2 - 7.5} y={isBottom ? interiorTop + bedH - 18 : interiorTop + 4} lampLit={lampLit} />
            <BedIso
              x={x + w - 10 - Math.min(44, Math.floor((availW - 22) / 2))}
              y={interiorTop}
              w={Math.min(44, Math.floor((availW - 22) / 2))}
              h={bedH}
              pillows={2}
              activePillows={Math.min(2, guests)}
              colors={colors}
              headboardAtBottom={isBottom}
            />
          </>
        ) : (
          <>
            <BedIso
              x={availLeft + 4}
              y={interiorTop + 2}
              w={Math.min(31, Math.floor((availW - 18) * 0.42))}
              h={bedH - 4}
              pillows={1}
              activePillows={Math.max(0, Math.min(1, guests - 2))}
              colors={colors}
              headboardAtBottom={isBottom}
            />
            <BedIso
              x={x + w - 10 - Math.min(42, Math.floor((availW - 18) * 0.56))}
              y={interiorTop}
              w={Math.min(42, Math.floor((availW - 18) * 0.56))}
              h={bedH}
              pillows={2}
              activePillows={Math.min(2, guests)}
              colors={colors}
              headboardAtBottom={isBottom}
            />
          </>
        )
      ) : (
        <>
          <NightstandIso x={availLeft + 6} y={isBottom ? interiorTop + bedH - 18 : interiorTop + 4} lampLit={lampLit} />
          <BedIso
            x={availLeft + 26}
            y={interiorTop}
            w={Math.min(52, Math.max(38, availW - 30))}
            h={bedH}
            pillows={Math.min(2, capacity)}
            activePillows={Math.min(2, guests)}
            colors={colors}
            headboardAtBottom={isBottom}
          />
        </>
      )}
    </g>
  );
}

function HorizontalBadgeIso({ box, signal, status, colors, selected }) {
  const { room, row, x, y, w } = box;
  const isSpecial = status === 'special';
  // Centered comfortably inside the open room area with clean breathing space from all walls
  const anchor = isoPoint(x + w * 0.48, row === 'top' ? y + 132 : y + 60, 22);
  const badgeW = Math.min(130, Math.max(100, Math.round(w * 0.64)));
  const badgeH = 46;
  const bx = Math.round(anchor.x - badgeW / 2);
  const by = Math.round(anchor.y - badgeH / 2);

  const occText = isSpecial ? '' : `${room.cantidad_huespedes}/${room.capacidad}`;
  const hasDep = Boolean(signal?.departureAlert);
  const hasArr = Boolean(signal?.hasArrivalToday);
  const pillCount = Number(hasDep) + Number(hasArr);
  const pillsSpan = pillCount > 0 ? pillCount * 16 + (pillCount - 1) * 3 + 10 : 8;
  const textMaxW = Math.max(32, badgeW - 11 - pillsSpan);
  const maxChars = Math.max(4, Math.floor(textMaxW / 6.7));

  const subtitle = isSpecial
    ? shortInternalLabel(room.uso_interno)
    : signal?.companyLabel || (room.cantidad_huespedes > 0 ? `${room.cantidad_huespedes} huésp.` : `Cap. ${room.capacidad}`);
  const clippedSub = subtitle.length > maxChars ? `${subtitle.slice(0, maxChars - 1).trimEnd()}…` : subtitle;
  const clipId = `hk-iso-clip-${room.id}`;

  return (
    <g className={styles.isoBadge}>
      <defs>
        <clipPath id={clipId}>
          <rect x={bx + 9} y={by + 24} width={textMaxW} height="19" />
        </clipPath>
      </defs>
      <rect x={bx} y={by + 2} width={badgeW} height={badgeH} rx="7" fill="#1e150e" opacity="0.16" />
      <rect
        x={bx}
        y={by}
        width={badgeW}
        height={badgeH}
        rx="7"
        fill={selected ? '#fff5ec' : '#fffefb'}
        stroke={selected ? '#a13c0b' : colors.badgeBorder}
        strokeWidth={selected ? '2' : '1.25'}
      />
      <rect x={bx + 1} y={by + 5} width="3.5" height={badgeH - 10} rx="1.75" fill={colors.accent} />

      {/* Top row: Room Number + Status text (always visible, never color-only) + Occupancy */}
      <text
        x={bx + 10}
        y={by + 20}
        fill={selected ? '#a13c0b' : '#202a2c'}
        fontSize="15.5"
        fontWeight="760"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {roomNumber(room)}
      </text>
      <text
        x={bx + 32}
        y={by + 19}
        data-room-status="true"
        fill={colors.accent}
        fontSize="9.2"
        fontWeight="740"
      >
        {shortStatus[status]}
      </text>
      {occText && (
        <text
          x={bx + badgeW - 7}
          y={by + 19}
          textAnchor="end"
          fill="#495659"
          fontSize="10.4"
          fontWeight="700"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {occText}
        </text>
      )}

      {/* Bottom row: Company / capacity / internal space (strictly clipped) + today signal glyphs */}
      <text
        x={bx + 10}
        y={by + 37}
        clipPath={`url(#${clipId})`}
        data-room-subtitle="true"
        fill={signal?.companyLabel ? '#202a2c' : '#545f60'}
        fontSize="9.8"
        fontWeight={signal?.companyLabel ? '680' : '550'}
      >
        {clippedSub}
      </text>

      {hasDep && (
        <g data-room-pill="dep">
          <rect
            x={bx + badgeW - (hasArr ? 41 : 22)}
            y={by + 26}
            width="16"
            height="14"
            rx="3.5"
            fill={signal.departureAlert === 'overdue' ? '#fbebec' : '#fff0e4'}
            stroke={signal.departureAlert === 'overdue' ? '#c25263' : '#d67a42'}
            strokeWidth="0.9"
          />
          <text
            x={bx + badgeW - (hasArr ? 33 : 14)}
            y={by + 36.5}
            textAnchor="middle"
            fill={signal.departureAlert === 'overdue' ? '#9c2538' : '#a13c0b'}
            fontSize="9.5"
            fontWeight="800"
          >
            ↗
          </text>
        </g>
      )}
      {hasArr && (
        <g data-room-pill="arr">
          <rect
            x={bx + badgeW - 22}
            y={by + 26}
            width="16"
            height="14"
            rx="3.5"
            fill="#e5f3f7"
            stroke="#5fa0b5"
            strokeWidth="0.9"
          />
          <text
            x={bx + badgeW - 14}
            y={by + 36.5}
            textAnchor="middle"
            fill="#175468"
            fontSize="9.5"
            fontWeight="800"
          >
            ↘
          </text>
        </g>
      )}
    </g>
  );
}

function CorridorWallSegment({ x, y, w, doorX, doorWidth, zH }) {
  const leftW = Math.max(0, doorX - doorWidth / 2 - x);
  const rightStart = doorX + doorWidth / 2;
  const rightW = Math.max(0, x + w - rightStart);
  const wallT = 5;
  return (
    <g pointerEvents="none">
      {leftW > 0 && (
        <ExtrudedBox x={x} y={y - wallT / 2} w={leftW} h={wallT} z0={0} z1={zH} top="#f9f2e7" front="#c4b099" side="#9c8670" />
      )}
      <polygon
        points={isoPoints([
          [doorX - doorWidth / 2, y - 3, 0.5],
          [doorX + doorWidth / 2, y - 3, 0.5],
          [doorX + doorWidth / 2, y + 3, 0.5],
          [doorX - doorWidth / 2, y + 3, 0.5],
        ])}
        fill="#a87c57"
      />
      {rightW > 0 && (
        <ExtrudedBox x={rightStart} y={y - wallT / 2} w={rightW} h={wallT} z0={0} z1={zH} top="#f9f2e7" front="#c4b099" side="#9c8670" />
      )}
    </g>
  );
}

export default function FloorPlanIso({
  geometry,
  floor,
  signals,
  selectedId,
  inspectedId,
  highlightedFilter,
  onSelect,
  onInspect,
  onLeave,
}) {
  const filtering = Boolean(highlightedFilter);
  const plinth = isoBoxFaces(0, 0, BUILDING.width, BUILDING.height, -ISO.plinthDepth, 0);
  const plinthLabelPos = isoPoint(BUILDING.width * 0.14, BUILDING.height + 2, -ISO.plinthDepth * 0.55);

  function renderRoom(box, isLastInRow) {
    const { room, row, x, y, w, h } = box;
    const signal = signals.get(room.id);
    const status = signal?.status ?? roomStatus(room);
    const colors = paletteIso[status] || paletteIso.available;
    const selected = room.id === selectedId;
    const highlighted = roomMatchesFilter(room, signal, highlightedFilter);
    const dimmed = filtering && !highlighted && !selected;
    const detailText = room.uso_interno || `${room.cantidad_huespedes}/${room.capacidad} huéspedes`;

    const badgeCenter = isoPoint(x + w * 0.48, row === 'top' ? y + 132 : y + 60, 22);
    const anchor = {
      xPct: (badgeCenter.x / ISO.viewWidth) * 100,
      yPct: (badgeCenter.y / ISO.viewHeight) * 100,
    };

    const classNames = [
      styles.svgRoom,
      styles[status],
      room.tipo === 'grande' ? styles.largeRoom : '',
    ].filter(Boolean).join(' ');

    return (
      <Fragment key={room.id}>
        <g
          role="button"
          tabIndex={0}
          className={classNames}
          aria-label={formatRoomAriaLabel(room, signal)}
          aria-pressed={selected}
          aria-controls="room-details"
          aria-describedby={inspectedId === room.id ? 'room-plan-tooltip' : undefined}
          data-room-button="true"
          data-highlighted={highlighted || undefined}
          data-dimmed={dimmed || undefined}
          onClick={() => onSelect(room)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelect(room);
            }
          }}
          onMouseEnter={() => onInspect(room, anchor)}
          onFocus={() => onInspect(room, anchor)}
          onMouseLeave={onLeave}
          onBlur={onLeave}
        >
          <desc>
            {`${roomName(room)} · ${statusLabels[status]} · ${detailText}${signal?.companies?.length ? ` · ${signal.companies.join(', ')}` : ''}${signal?.nextDeparture ? ` · Salida ${formatDate(signal.nextDeparture)}` : ''}`}
          </desc>

          <polygon
            points={isoPoints([[x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0]])}
            fill={selected ? '#ffe9d6' : highlighted ? colors.floorTint : colors.floor}
            className={styles.svgRoomFloor}
          />
          <polygon
            points={isoPoints([[x, y, 0.2], [x + w, y, 0.2], [x + w, y + 14, 0.2], [x, y + 14, 0.2]])}
            fill="#3c2a1b"
            opacity="0.09"
            pointerEvents="none"
          />
          <polygon
            points={isoPoints([[x, y, 0.2], [x + 12, y, 0.2], [x + 12, y + h, 0.2], [x, y + h, 0.2]])}
            fill="#3c2a1b"
            opacity="0.06"
            pointerEvents="none"
          />
          <polygon
            points={isoPoints(
              row === 'top'
                ? [[x + 4, y + 4, 0.3], [x + w - 4, y + 4, 0.3], [x + w - 4, y + 10, 0.3], [x + 4, y + 10, 0.3]]
                : [[x + 4, y + h - 10, 0.3], [x + w - 4, y + h - 10, 0.3], [x + w - 4, y + h - 4, 0.3], [x + 4, y + h - 4, 0.3]],
            )}
            fill={colors.accent}
            opacity="0.88"
            pointerEvents="none"
          />
          <RoomFurnitureIso box={box} status={status} colors={colors} />
          <polygon
            points={isoPoints([[x + 3.5, y + 3.5, 0.6], [x + w - 3.5, y + 3.5, 0.6], [x + w - 3.5, y + h - 3.5, 0.6], [x + 3.5, y + h - 3.5, 0.6]])}
            fill="none"
            className={styles.svgRoomRing}
            stroke={selected ? '#a13c0b' : highlighted ? colors.accent : 'transparent'}
            strokeWidth={selected ? '3.2' : highlighted ? '2.4' : '2'}
            pointerEvents="none"
          />
          {/* Distinct keyboard focus ring (visible even when already selected) */}
          <polygon
            points={isoPoints([[x + 8, y + 8, 0.8], [x + w - 8, y + 8, 0.8], [x + w - 8, y + h - 8, 0.8], [x + 8, y + h - 8, 0.8]])}
            fill="none"
            className={styles.svgRoomFocus}
            pointerEvents="none"
          />
          <HorizontalBadgeIso box={box} signal={signal} status={status} colors={colors} selected={selected} />
        </g>
        {/* Structural partition wall rendered outside the interactive room group so filtering never fades building walls */}
        {!isLastInRow && (
          <g pointerEvents="none">
            <ExtrudedBox
              x={x + w - 2.5}
              y={y + 2}
              w={5}
              h={h - 4}
              z0={0}
              z1={ISO.wallPartition}
              top="#faf4ea"
              front="#bfa992"
              side="#9a846e"
            />
          </g>
        )}
      </Fragment>
    );
  }

  return (
    <svg
      className={styles.planSvg}
      viewBox={`0 0 ${ISO.viewWidth} ${ISO.viewHeight}`}
      role="group"
      aria-label={`Maqueta arquitectónica 2.5D del piso ${floor}`}
      data-perspective="true"
    >
      <defs>
        <radialGradient id="hk-iso-stage" cx="30%" cy="18%" r="82%">
          <stop offset="0%" stopColor="#fdfaf3" />
          <stop offset="60%" stopColor="#f2e9da" />
          <stop offset="100%" stopColor="#e5d8c4" />
        </radialGradient>
        <linearGradient id="hk-plinth-front" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#947d66" />
          <stop offset="100%" stopColor="#65523f" />
        </linearGradient>
        <filter id="hk-iso-shadow" x="-8%" y="-8%" width="118%" height="124%">
          <feGaussianBlur stdDeviation="11" />
        </filter>
      </defs>

      <rect x="0" y="0" width={ISO.viewWidth} height={ISO.viewHeight} fill="url(#hk-iso-stage)" />

      <text x="28" y="32" fill="#4f4338" fontSize="11.5" fontWeight="700" letterSpacing="0.1em">
        {`HOTEL KARIM · PISO ${floor} · MAQUETA 2.5D`}
      </text>
      <text x={ISO.viewWidth - 28} y="32" textAnchor="end" fill="#6b5c4d" fontSize="10.8" fontWeight="600" letterSpacing="0.06em">
        {`${geometry.all.length} UNIDADES`}
      </text>

      <polygon
        points={isoPoints([
          [16, 18, -ISO.plinthDepth - 10],
          [BUILDING.width + 20, 18, -ISO.plinthDepth - 10],
          [BUILDING.width + 20, BUILDING.height + 22, -ISO.plinthDepth - 10],
          [16, BUILDING.height + 22, -ISO.plinthDepth - 10],
        ])}
        fill="#2e2014"
        opacity="0.2"
        filter="url(#hk-iso-shadow)"
        pointerEvents="none"
      />

      {/* Base slab / plinth */}
      <g pointerEvents="none">
        <polygon points={plinth.front} fill="url(#hk-plinth-front)" />
        <polygon points={plinth.right} fill="#544333" />
        <polygon points={plinth.top} fill="#d7c7b2" />
        <text
          x={plinthLabelPos.x}
          y={plinthLabelPos.y}
          fill="#f3e9d9"
          fontSize="10"
          fontWeight="700"
          letterSpacing="0.12em"
          transform={`rotate(11.9 ${plinthLabelPos.x} ${plinthLabelPos.y})`}
          opacity="0.88"
        >
          {`HOTEL KARIM · PISO ${floor}`}
        </text>
      </g>

      {/* Central Corridor Floor (drawn before top corridor wall so doorway thresholds sit cleanly on top) */}
      <g pointerEvents="none">
        <polygon
          points={isoPoints([
            [0, BUILDING.corridorY, 0],
            [BUILDING.width, BUILDING.corridorY, 0],
            [BUILDING.width, BUILDING.bottomRowY, 0],
            [0, BUILDING.bottomRowY, 0],
          ])}
          fill="#dde6e8"
        />
        {Array.from({ length: 14 }, (_, idx) => {
          const lx = (idx + 1) * (BUILDING.width / 15);
          const p1 = isoPoint(lx, BUILDING.corridorY, 0.2);
          const p2 = isoPoint(lx, BUILDING.bottomRowY, 0.2);
          return <line key={idx} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#bdcdd2" strokeWidth="0.9" />;
        })}
        <polygon
          points={isoPoints([
            [0, BUILDING.corridorY, 0.3],
            [BUILDING.width, BUILDING.corridorY, 0.3],
            [BUILDING.width, BUILDING.corridorY + 18, 0.3],
            [0, BUILDING.corridorY + 18, 0.3],
          ])}
          fill="#2d3a3f"
          opacity="0.11"
        />
      </g>

      {/* Back & Left outer walls (top row) */}
      <g pointerEvents="none">
        <ExtrudedBox x={0} y={-6} w={BUILDING.width} h={8} z0={0} z1={ISO.wallBack} top="#fcf7ef" front="#e5d9c8" side="#a38d76" />
        {geometry.top.map((box) => {
          if (box.room.uso_interno) return null;
          const winW = Math.min(72, box.w * 0.44);
          const wx = box.x + (box.w - winW) / 2;
          return (
            <g key={`bw-${box.room.id}`}>
              <polygon
                points={isoPoints([[wx, 2, 16], [wx + winW, 2, 16], [wx + winW, 2, 36], [wx, 2, 36]])}
                fill="#b8d7e5"
                stroke="#7f9aa6"
                strokeWidth="1"
              />
              <line
                x1={isoPoint(wx + winW / 2, 2, 16).x}
                y1={isoPoint(wx + winW / 2, 2, 16).y}
                x2={isoPoint(wx + winW / 2, 2, 36).x}
                y2={isoPoint(wx + winW / 2, 2, 36).y}
                stroke="#f8f3eb"
                strokeWidth="1.2"
              />
            </g>
          );
        })}
        <ExtrudedBox x={-6} y={0} w={8} h={BUILDING.corridorY} z0={0} z1={ISO.wallPartition + 4} top="#fcf7ef" front="#ccbba6" side="#b5a28c" />
      </g>

      {/* Top Row Rooms */}
      {geometry.top.map((box, index) => renderRoom(box, index === geometry.top.length - 1))}

      {/* Top Row Corridor Wall & Right outer wall (outside interactive groups so never dimmed) */}
      {geometry.top.map((box) => (
        <CorridorWallSegment
          key={`tcw-${box.room.id}`}
          x={box.x}
          y={BUILDING.corridorY}
          w={box.w}
          doorX={box.doorX}
          doorWidth={box.doorWidth}
          zH={ISO.wallCorridor}
        />
      ))}
      <g pointerEvents="none">
        <ExtrudedBox x={BUILDING.width - 2} y={0} w={8} h={BUILDING.corridorY} z0={0} z1={ISO.wallPartition + 4} top="#fcf7ef" front="#bda891" side="#917b65" />
      </g>

      {/* Corridor architectural features: high-contrast 3D stepped staircase & label */}
      <g pointerEvents="none">
        {[0, 1, 2, 3, 4].map((step) => (
          <ExtrudedBox
            key={step}
            x={16 + step * 12}
            y={BUILDING.corridorY + 18}
            w={12}
            h={52}
            z0={0}
            z1={3 + step * 2.8}
            top="#cddce1"
            front="#7d95a0"
            side="#5e7782"
            stroke="#5a727d"
            strokeWidth="0.45"
          />
        ))}
        {/* Stair handrail line */}
        {(() => {
          const r1 = isoPoint(16, BUILDING.corridorY + 18, 12);
          const r2 = isoPoint(76, BUILDING.corridorY + 18, 26);
          return <line x1={r1.x} y1={r1.y} x2={r2.x} y2={r2.y} stroke="#36515c" strokeWidth="1.6" strokeLinecap="round" />;
        })()}
        {(() => {
          const cp = isoPoint(BUILDING.width * 0.5, BUILDING.corridorY + BUILDING.corridorDepth * 0.5, 1);
          return (
            <g>
              <rect x={cp.x - 42} y={cp.y - 11} width="84" height="22" rx="4" fill="#fffdf9" fillOpacity="0.92" stroke="#afc3ca" strokeWidth="1" />
              <text x={cp.x} y={cp.y + 4} textAnchor="middle" fill="#25424b" fontSize="10.2" fontWeight="700" letterSpacing="0.12em">
                PASILLO
              </text>
            </g>
          );
        })()}
      </g>

      {/* Bottom Row Corridor Wall (behind bottom rooms) */}
      {geometry.bottom.map((box) => (
        <CorridorWallSegment
          key={`bcw-${box.room.id}`}
          x={box.x}
          y={BUILDING.bottomRowY}
          w={box.w}
          doorX={box.doorX}
          doorWidth={box.doorWidth}
          zH={ISO.wallCorridor}
        />
      ))}

      <g pointerEvents="none">
        <ExtrudedBox x={-6} y={BUILDING.bottomRowY} w={8} h={BUILDING.rowDepth} z0={0} z1={ISO.wallPartition} top="#fcf7ef" front="#ccbba6" side="#b5a28c" />
      </g>

      {/* Bottom Row Rooms */}
      {geometry.bottom.map((box, index) => renderRoom(box, index === geometry.bottom.length - 1))}

      {/* Right outer wall (bottom row) & low front architectural cutaway lip */}
      <g pointerEvents="none">
        <ExtrudedBox x={BUILDING.width - 2} y={BUILDING.bottomRowY} w={8} h={BUILDING.rowDepth} z0={0} z1={ISO.wallPartition} top="#fcf7ef" front="#bda891" side="#917b65" />
        <ExtrudedBox x={-6} y={BUILDING.height - 2} w={BUILDING.width + 12} h={8} z0={0} z1={ISO.wallFrontLip} top="#fcf7ef" front="#b8a18a" side="#8a745f" />
      </g>
    </svg>
  );
}
