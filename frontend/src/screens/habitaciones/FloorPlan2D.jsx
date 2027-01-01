import { formatDate } from '../../utils/dates';
import { BUILDING } from './floorGeometry';
import { formatRoomAriaLabel, roomMatchesFilter } from './roomSignals';
import { roomName, roomNumber, roomStatus, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

const MARGIN_X = 22;
const MARGIN_TOP = 38;
const MARGIN_BOTTOM = 16;

const shortStatus = {
  available: 'Libre',
  occupied: 'Ocupada',
  cleaning: 'Limpieza',
  maintenance: 'Mant.',
  special: 'Interno',
};

const palette2D = {
  available: {
    floor: '#eef6f1',
    accent: '#28724f',
    bedFill: '#d8e7de',
    bedStroke: '#5b8a70',
    pillowActive: '#c2dfce',
    badgeBg: '#ffffff',
    badgeBorder: '#b7d4c4',
  },
  occupied: {
    floor: '#fdf3ea',
    accent: '#a75218',
    bedFill: '#f1c7a4',
    bedStroke: '#a75218',
    pillowActive: '#e69b63',
    badgeBg: '#fffdfb',
    badgeBorder: '#dfbe9f',
  },
  cleaning: {
    floor: '#eef5fb',
    accent: '#27628d',
    bedFill: '#cfe3f2',
    bedStroke: '#3b739c',
    pillowActive: '#b7d6ee',
    badgeBg: '#ffffff',
    badgeBorder: '#b0cde2',
  },
  maintenance: {
    floor: '#f5eff2',
    accent: '#775362',
    bedFill: '#dfd2d8',
    bedStroke: '#775362',
    pillowActive: '#cbb8c1',
    badgeBg: '#ffffff',
    badgeBorder: '#cbbac2',
  },
  special: {
    floor: '#edf2f4',
    accent: '#546870',
    bedFill: '#d6e1e6',
    bedStroke: '#546870',
    pillowActive: '#d6e1e6',
    badgeBg: '#f9fbfc',
    badgeBorder: '#bdc9cf',
  },
};

function isBoilerRoom(room) {
  return /termotanque/i.test(room.uso_interno || '') || room.numero === 4;
}

function shortInternalLabel(usoInterno) {
  if (/termotanque/i.test(usoInterno || '')) return 'Termotanque';
  return usoInterno || 'Uso interno';
}

function Bed2D({ x, y, w, h, pillows, activePillows, colors, headboardAtBottom }) {
  const headH = 6;
  const headY = headboardAtBottom ? y + h - headH : y;
  const pillowH = 10;
  const pillowY = headboardAtBottom ? headY - pillowH - 3 : y + headH + 3;
  const duvetY = headboardAtBottom ? y + 3 : pillowY + pillowH + 4;
  const duvetH = Math.max(16, h - headH - pillowH - 11);
  const foldY = headboardAtBottom ? duvetY + duvetH - 6 : duvetY;
  const gap = 3;
  const pillowW = (w - 8 - gap * (pillows - 1)) / pillows;

  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="3" fill="#ffffff" stroke="#6f7c80" strokeWidth="1.15" />
      <rect x={x - 1} y={headY} width={w + 2} height={headH} rx="1.5" fill="#4f5d63" />
      {Array.from({ length: pillows }, (_, idx) => {
        const px = x + 4 + idx * (pillowW + gap);
        const lit = idx < activePillows;
        return (
          <rect
            key={idx}
            x={px}
            y={pillowY}
            width={pillowW}
            height={pillowH}
            rx="2.5"
            fill={lit ? colors.pillowActive : '#f8f7f3'}
            stroke={lit ? colors.bedStroke : '#95a1a6'}
            strokeWidth="0.95"
          />
        );
      })}
      <rect x={x + 2.5} y={duvetY} width={w - 5} height={duvetH} rx="2" fill={colors.bedFill} stroke={colors.bedStroke} strokeWidth="0.9" />
      <line x1={x + 3.5} y1={foldY} x2={x + w - 3.5} y2={foldY} stroke="#ffffff" strokeWidth="1.5" opacity="0.85" />
    </g>
  );
}

function Bath2D({ rect, isBottom, bathSide }) {
  const { x, y, w, h } = rect;
  const flip = bathSide === 'right';
  const showerX = flip ? x + w - 20 : x + 4;
  const fixtureX = flip ? x + 5 : x + w - 19;

  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#e9eceb" stroke="#5b686e" strokeWidth="1.3" />
      <line x1={x} y1={y + h / 3} x2={x + w} y2={y + h / 3} stroke="#cfd7d9" strokeWidth="0.7" />
      <line x1={x} y1={y + (h * 2) / 3} x2={x + w} y2={y + (h * 2) / 3} stroke="#cfd7d9" strokeWidth="0.7" />
      <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#cfd7d9" strokeWidth="0.7" />
      <rect x={showerX} y={isBottom ? y + h - 22 : y + 4} width="16" height="18" rx="2" fill="#f7f9f9" stroke="#7d8d94" strokeWidth="0.95" />
      <circle cx={showerX + 8} cy={isBottom ? y + h - 13 : y + 13} r="2" fill="#7d8d94" />
      <rect x={fixtureX} y={isBottom ? y + h - 19 : y + 5} width="13" height="14" rx="5.5" fill="#ffffff" stroke="#7d8d94" strokeWidth="0.95" />
      <rect x={fixtureX} y={isBottom ? y + 6 : y + h - 20} width="14" height="14" rx="2" fill="#ffffff" stroke="#7d8d94" strokeWidth="0.95" />
      <ellipse cx={fixtureX + 7} cy={isBottom ? y + 13 : y + h - 13} rx="4.2" ry="3.2" fill="#e2ebee" stroke="#7d8d94" strokeWidth="0.8" />
    </g>
  );
}

function SpecialInterior2D({ room, x, y, w, isBottom }) {
  const topY = isBottom ? y + 108 : y + 16;
  if (isBoilerRoom(room)) {
    const cx1 = x + w * 0.34;
    const cx2 = x + w * 0.68;
    const cy = topY + 34;
    return (
      <g>
        <path d={`M ${x + 14} ${topY + 6} H ${x + w - 14}`} stroke="#c7592d" strokeWidth="2.4" strokeLinecap="round" />
        <path d={`M ${x + 14} ${topY + 12} H ${x + w - 14}`} stroke="#268db1" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx={cx1} cy={cy} r="20" fill="#dbe6eb" stroke="#476271" strokeWidth="1.4" />
        <circle cx={cx1} cy={cy} r="13" fill="#f2f7f9" stroke="#7c96a3" strokeWidth="0.95" />
        <circle cx={cx1} cy={cy} r="3.5" fill="#c7592d" />
        <circle cx={cx2} cy={cy} r="16" fill="#dbe6eb" stroke="#476271" strokeWidth="1.4" />
        <circle cx={cx2} cy={cy} r="9.5" fill="#f2f7f9" stroke="#7c96a3" strokeWidth="0.95" />
        <circle cx={cx2} cy={cy} r="3" fill="#268db1" />
      </g>
    );
  }
  const shelfW = Math.max(40, (w - 30) / 2);
  return (
    <g>
      {[0, 1].map((col) => {
        const sx = x + 12 + col * (shelfW + 6);
        return (
          <g key={col}>
            <rect x={sx} y={topY} width={shelfW} height="62" rx="2" fill="#e2eaed" stroke="#5c7079" strokeWidth="1.15" />
            <line x1={sx} y1={topY + 21} x2={sx + shelfW} y2={topY + 21} stroke="#8ea1aa" strokeWidth="0.9" />
            <line x1={sx} y1={topY + 42} x2={sx + shelfW} y2={topY + 42} stroke="#8ea1aa" strokeWidth="0.9" />
            <rect x={sx + 5} y={topY + 5} width={shelfW * 0.45} height="11" rx="1.2" fill="#d7c2a3" stroke="#7c6648" strokeWidth="0.8" />
            <rect x={sx + shelfW * 0.56} y={topY + 26} width={shelfW * 0.34} height="11" rx="1.2" fill="#c9d7dd" stroke="#647982" strokeWidth="0.8" />
            <rect x={sx + 6} y={topY + 47} width={shelfW * 0.58} height="10" rx="1.2" fill="#cfb38d" stroke="#7c6648" strokeWidth="0.8" />
          </g>
        );
      })}
    </g>
  );
}

function RoomFurniture2D({ box, status, colors }) {
  const { room, row, x, y, w, hasBath, bathRect, bathSide, bedroomRect } = box;
  const isBottom = row === 'bottom';
  if (status === 'special') {
    return <SpecialInterior2D room={room} x={x} y={y} w={w} isBottom={isBottom} />;
  }

  const guests = Math.max(0, room.cantidad_huespedes || 0);
  const capacity = Math.max(1, room.capacidad || 2);
  const isLarge = room.tipo === 'grande' || capacity >= 3;
  const lampLit = status === 'occupied' && guests > 0;
  const availLeft = bedroomRect.x;
  const availW = bedroomRect.w;
  const interiorTop = bedroomRect.y + (isBottom ? 4 : 2);
  const bedH = 66;

  return (
    <g>
      {hasBath && bathRect && <Bath2D rect={bathRect} isBottom={isBottom} bathSide={bathSide} />}
      {isLarge ? (
        capacity >= 4 ? (
          <>
            <Bed2D
              x={availLeft + 2}
              y={interiorTop}
              w={Math.min(46, Math.floor((availW - 18) / 2))}
              h={bedH}
              pillows={2}
              activePillows={Math.max(0, Math.min(2, guests - 2))}
              colors={colors}
              headboardAtBottom={isBottom}
            />
            <g>
              <rect
                x={availLeft + availW / 2 - 6.5}
                y={isBottom ? interiorTop + bedH - 16 : interiorTop + 3}
                width="13"
                height="13"
                rx="2"
                fill="#ebe2d5"
                stroke="#6b7478"
                strokeWidth="0.95"
              />
              <circle
                cx={availLeft + availW / 2}
                cy={isBottom ? interiorTop + bedH - 9.5 : interiorTop + 9.5}
                r="3"
                fill={lampLit ? '#f4a24c' : '#fffdf8'}
                stroke={lampLit ? '#a75218' : '#7d878c'}
                strokeWidth="0.85"
              />
            </g>
            <Bed2D
              x={availLeft + availW - 2 - Math.min(46, Math.floor((availW - 18) / 2))}
              y={interiorTop}
              w={Math.min(46, Math.floor((availW - 18) / 2))}
              h={bedH}
              pillows={2}
              activePillows={Math.min(2, guests)}
              colors={colors}
              headboardAtBottom={isBottom}
            />
          </>
        ) : (
          <>
            <Bed2D
              x={availLeft + 2}
              y={interiorTop + 2}
              w={Math.min(32, Math.floor((availW - 12) * 0.42))}
              h={bedH - 4}
              pillows={1}
              activePillows={Math.max(0, Math.min(1, guests - 2))}
              colors={colors}
              headboardAtBottom={isBottom}
            />
            <Bed2D
              x={availLeft + availW - 2 - Math.min(44, Math.floor((availW - 12) * 0.56))}
              y={interiorTop}
              w={Math.min(44, Math.floor((availW - 12) * 0.56))}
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
          <rect
            x={bathSide === 'left' ? availLeft + 3 : availLeft + availW - 18}
            y={isBottom ? interiorTop + bedH - 17 : interiorTop + 3}
            width="15"
            height="15"
            rx="2"
            fill="#ebe2d5"
            stroke="#6b7478"
            strokeWidth="0.95"
          />
          <circle
            cx={bathSide === 'left' ? availLeft + 10.5 : availLeft + availW - 10.5}
            cy={isBottom ? interiorTop + bedH - 9.5 : interiorTop + 10.5}
            r="3.2"
            fill={lampLit ? '#f4a24c' : '#fffdf8'}
            stroke={lampLit ? '#a75218' : '#7d878c'}
            strokeWidth="0.85"
          />
          <Bed2D
            x={bathSide === 'left' ? availLeft + 22 : availLeft + 3}
            y={interiorTop}
            w={Math.min(54, Math.max(38, availW - 25))}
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

function buildSignalPills2D(signal, compact) {
  const pills = [];
  if (signal?.departureAlert) {
    pills.push({
      key: 'dep',
      text: compact ? '↗' : (signal.departureAlert === 'overdue' ? '↗ Venc.' : '↗ Hoy'),
      bg: signal.departureAlert === 'overdue' ? '#fbebec' : '#fff0e4',
      border: signal.departureAlert === 'overdue' ? '#c25263' : '#d67a42',
      color: signal.departureAlert === 'overdue' ? '#9c2538' : '#9c3c0e',
      w: compact ? 18 : (signal.departureAlert === 'overdue' ? 44 : 40),
    });
  }
  if (signal?.hasArrivalToday) {
    pills.push({
      key: 'arr',
      text: compact ? '↘' : '↘ Llega',
      bg: '#e5f3f7',
      border: '#5fa0b5',
      color: '#175468',
      w: compact ? 18 : 44,
    });
  }
  return pills;
}

function RoomPlate2D({ box, signal, status, colors, selected }) {
  const { room, row, x, y, w } = box;
  const plateW = w - 14;
  const plateH = 56;
  const plateX = x + 7;
  const plateY = row === 'top' ? y + 108 : y + 30;
  const isSpecial = status === 'special';
  const occText = isSpecial ? '' : `${room.cantidad_huespedes}/${room.capacidad}`;

  const bothSignals = Boolean(signal?.departureAlert && signal?.hasArrivalToday);
  const compactPills = bothSignals && plateW < 176;
  const pills = buildSignalPills2D(signal, compactPills);
  const pillsSpan = pills.length
    ? pills.reduce((sum, pill) => sum + pill.w, 0) + (pills.length - 1) * 4 + 6
    : 0;
  const textMaxW = Math.max(28, plateW - 18 - pillsSpan);
  const maxChars = Math.max(4, Math.floor(textMaxW / 7.1));

  const subtitle = isSpecial
    ? shortInternalLabel(room.uso_interno)
    : signal?.companyLabel || (room.cantidad_huespedes > 0 ? `${room.cantidad_huespedes}/${room.capacidad} huésp.` : `Cap. ${room.capacidad}`);
  const trimmedSubtitle = subtitle.length > maxChars ? `${subtitle.slice(0, maxChars - 1).trimEnd()}…` : subtitle;
  const clipId = `hk-p2d-clip-${room.id}`;

  let pillCursor = plateX + plateW - 7;
  const placedPills = pills.map((pill) => {
    pillCursor -= pill.w;
    const px = pillCursor;
    pillCursor -= 4;
    return { ...pill, x: px };
  });

  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={plateX + 8} y={plateY + 32} width={textMaxW} height="22" />
        </clipPath>
      </defs>
      <rect
        x={plateX}
        y={plateY}
        width={plateW}
        height={plateH}
        rx="6"
        fill={selected ? '#fff6ef' : colors.badgeBg}
        stroke={selected ? '#a13c0b' : colors.badgeBorder}
        strokeWidth={selected ? '1.8' : '1.15'}
      />
      <circle cx={plateX + 12} cy={plateY + 17} r="4.2" fill={colors.accent} />
      <text
        x={plateX + 21}
        y={plateY + 23}
        fill={selected ? '#a13c0b' : '#202a2c'}
        fontSize="19.5"
        fontWeight="760"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {roomNumber(room)}
      </text>
      <text x={plateX + 49} y={plateY + 20} fill={colors.accent} fontSize="10.4" fontWeight="700">
        {shortStatus[status]}
      </text>
      {occText && (
        <text
          x={plateX + plateW - 8}
          y={plateY + 20}
          textAnchor="end"
          fill="#495659"
          fontSize="11.4"
          fontWeight="700"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {occText}
        </text>
      )}
      <line x1={plateX + 8} y1={plateY + 31} x2={plateX + plateW - 8} y2={plateY + 31} stroke="#e3e0d6" strokeWidth="0.8" />
      <text
        x={plateX + 9}
        y={plateY + 46}
        clipPath={`url(#${clipId})`}
        data-room-subtitle="true"
        fill={signal?.companyLabel ? '#202a2c' : '#545f60'}
        fontSize="10.4"
        fontWeight={signal?.companyLabel ? '650' : '550'}
      >
        {trimmedSubtitle}
      </text>
      {placedPills.map((pill) => (
        <g key={pill.key} data-room-pill={pill.key}>
          <rect x={pill.x} y={plateY + 35.5} width={pill.w} height="15" rx="3.5" fill={pill.bg} stroke={pill.border} strokeWidth="0.9" />
          <text
            x={pill.x + pill.w / 2}
            y={plateY + 46}
            textAnchor="middle"
            fill={pill.color}
            fontSize={compactPills ? '9.8' : '8.6'}
            fontWeight="750"
          >
            {pill.text}
          </text>
        </g>
      ))}
    </g>
  );
}

function DoorOpening2D({ box }) {
  const { row, doorX, doorY, doorWidth, doorSide } = box;
  const half = doorWidth / 2;
  const xStart = doorX - half;
  const xEnd = doorX + half;
  const hingeX = doorSide === 'right' ? xEnd : xStart;
  const swingDir = doorSide === 'right' ? -1 : 1;
  const dirY = row === 'top' ? -1 : 1;
  const leafLen = doorWidth * 0.9;
  const leafEndX = hingeX + swingDir * leafLen * 0.84;
  const leafEndY = doorY + dirY * leafLen * 0.52;
  const farX = doorSide === 'right' ? xStart : xEnd;
  // SVG +Y points downward: convex outward sweep requires 0 for (top,left)/(bottom,right) and 1 otherwise
  const sweepFlag = (row === 'top') === (doorSide === 'left') ? 0 : 1;

  return (
    <g pointerEvents="none">
      <rect x={xStart} y={doorY - 3.5} width={doorWidth} height="7" fill="#eef2f3" />
      <path
        d={`M ${farX} ${doorY} A ${leafLen} ${leafLen} 0 0 ${sweepFlag} ${leafEndX} ${leafEndY}`}
        fill="none"
        stroke="#7a8990"
        strokeWidth="0.95"
        strokeDasharray="2.5 2.5"
      />
      <line x1={hingeX} y1={doorY} x2={leafEndX} y2={leafEndY} stroke="#3c4b52" strokeWidth="2.1" strokeLinecap="round" />
    </g>
  );
}

function WindowGlazing2D({ box }) {
  const { windowRect } = box;
  if (!windowRect) return null;
  const { x: wx, y: wy, w: winW } = windowRect;
  return (
    <g pointerEvents="none">
      <rect x={wx} y={wy - 4} width={winW} height="8" fill="#d9edf5" stroke="#36464d" strokeWidth="1.1" />
      <line x1={wx + 2} y1={wy} x2={wx + winW - 2} y2={wy} stroke="#6ea5bc" strokeWidth="1.2" />
      <line x1={wx + winW / 2} y1={wy - 4} x2={wx + winW / 2} y2={wy + 4} stroke="#36464d" strokeWidth="1.1" />
    </g>
  );
}

function CompactCommonAreas2D({ floor, compact, totalPlanW }) {
  const areaFills = {
    dining: '#f5efe4',
    kitchen: '#eff1ee',
    office: '#f1eee8',
    reception: '#f8efe6',
    hall: '#ebf1f3',
    stairs: '#e2ebef',
    pool: '#e8f1eb',
  };

  return (
    <g pointerEvents="none">
      {compact.areas.map((area) => (
        <g key={area.id}>
          <rect
            x={area.x}
            y={area.y}
            width={area.w}
            height={area.h}
            fill={areaFills[area.kind] || '#f2f1ec'}
            stroke="#5b6970"
            strokeWidth="1.4"
          />
          {area.kind === 'stairs' && (
            <g>
              {Array.from({ length: 7 }, (_, idx) => {
                const sy = area.y + 16 + idx * ((area.h - 32) / 6);
                return <line key={idx} x1={area.x + 12} y1={sy} x2={area.x + area.w - 12} y2={sy} stroke="#7c949e" strokeWidth="1.1" />;
              })}
              <path
                d={`M ${area.x + area.w / 2} ${area.y + area.h - 14} V ${area.y + 18} M ${area.x + area.w / 2 - 5} ${area.y + 24} L ${area.x + area.w / 2} ${area.y + 18} L ${area.x + area.w / 2 + 5} ${area.y + 24}`}
                fill="none"
                stroke="#174953"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
          {area.kind === 'pool' && (
            <g>
              <rect
                x={area.x + 28}
                y={area.y + 42}
                width={area.w - 56}
                height={area.h - 92}
                rx="6"
                fill="#2e7b56"
                stroke="#7a5337"
                strokeWidth="5"
              />
              <circle cx={area.x + area.w * 0.5} cy={area.y + area.h * 0.45} r="3" fill="#fffdf8" />
            </g>
          )}
          {area.kind === 'reception' && (
            <g>
              <rect x={area.x + 24} y={area.y + 34} width={area.w - 48} height="22" rx="4" fill="#d9c0a3" stroke="#7d5c3f" strokeWidth="1.2" />
              <path
                d={`M ${area.x + 6} ${area.y + area.h * 0.65} H ${area.x + 36} M ${area.x + 29} ${area.y + area.h * 0.65 - 6} L ${area.x + 36} ${area.y + area.h * 0.65} L ${area.x + 29} ${area.y + area.h * 0.65 + 6}`}
                fill="none"
                stroke="#28724f"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
          {area.kind === 'stairs' && (
            <rect
              x={area.x + area.w / 2 - 28}
              y={area.y + area.h / 2 - 9}
              width="56"
              height="18"
              rx="3"
              fill="#f8fbfc"
              fillOpacity="0.92"
              stroke="#b7c8ce"
              strokeWidth="0.9"
            />
          )}
          <text
            x={area.x + area.w / 2}
            y={area.kind === 'pool' ? area.y + area.h - 18 : area.kind === 'reception' ? area.y + area.h - 24 : area.y + area.h / 2 + 4}
            textAnchor="middle"
            fill="#34454c"
            fontSize="10.2"
            fontWeight="700"
            letterSpacing="0.04em"
          >
            {area.label}
          </text>
        </g>
      ))}

      {/* Patio Interno strip along the bottom */}
      <rect
        x={-compact.leftWidth}
        y={BUILDING.height}
        width={totalPlanW}
        height={compact.patioHeight}
        fill={floor === 2 ? '#eef3f0' : '#e6efe7'}
        stroke="#7e9485"
        strokeWidth="1.2"
        strokeDasharray={floor === 2 ? '5 4' : undefined}
      />
      <text
        x={-compact.leftWidth + totalPlanW / 2}
        y={BUILDING.height + 21}
        textAnchor="middle"
        fill="#395748"
        fontSize="10.4"
        fontWeight="700"
        letterSpacing="0.12em"
      >
        {compact.patioLabel}
      </text>
    </g>
  );
}

export default function FloorPlan2D({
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
  const compact = geometry.common.compact2D;
  const totalPlanW = compact.leftWidth + BUILDING.width;
  const totalPlanH = BUILDING.height + compact.patioHeight;
  const viewW = totalPlanW + MARGIN_X * 2;
  const viewH = totalPlanH + MARGIN_TOP + MARGIN_BOTTOM;
  const wingOffsetX = MARGIN_X + compact.leftWidth;
  const wingOffsetY = MARGIN_TOP;

  function renderRoom(box) {
    const { room, row, x, y, w, h } = box;
    const signal = signals.get(room.id);
    const status = signal?.status ?? roomStatus(room);
    const colors = palette2D[status] || palette2D.available;
    const selected = room.id === selectedId;
    const highlighted = roomMatchesFilter(room, signal, highlightedFilter);
    const dimmed = filtering && !highlighted && !selected;
    const detailText = room.uso_interno || `${room.cantidad_huespedes}/${room.capacidad} huéspedes`;
    const anchor = {
      xPct: ((wingOffsetX + x + w / 2) / viewW) * 100,
      yPct: ((wingOffsetY + y + (row === 'top' ? h * 0.55 : h * 0.45)) / viewH) * 100,
    };

    const classNames = [
      styles.svgRoom,
      styles[status],
      room.tipo === 'grande' ? styles.largeRoom : '',
    ].filter(Boolean).join(' ');

    return (
      <g
        key={room.id}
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
        <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} fill={colors.floor} className={styles.svgRoomFloor} />
        {status === 'special' ? (
          <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} fill="url(#hk-special-hatch)" pointerEvents="none" />
        ) : (
          <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} fill="url(#hk-floor-planks)" pointerEvents="none" />
        )}
        <rect
          x={x + 4}
          y={row === 'top' ? y + 4 : y + h - 8}
          width={w - 8}
          height="4"
          rx="1"
          fill={colors.accent}
          opacity="0.92"
        />
        <RoomFurniture2D box={box} status={status} colors={colors} />
        <RoomPlate2D box={box} signal={signal} status={status} colors={colors} selected={selected} />
        <rect
          x={x + 4.5}
          y={y + 4.5}
          width={w - 9}
          height={h - 9}
          rx="3"
          fill="none"
          className={styles.svgRoomRing}
          stroke={selected ? '#a13c0b' : highlighted ? colors.accent : 'transparent'}
          strokeWidth={selected ? '3' : highlighted ? '2.4' : '2'}
          pointerEvents="none"
        />
        <rect
          x={x + 8}
          y={y + 8}
          width={w - 16}
          height={h - 16}
          rx="4"
          fill="none"
          className={styles.svgRoomFocus}
          pointerEvents="none"
        />
      </g>
    );
  }

  return (
    <svg
      className={styles.planSvg}
      viewBox={`0 0 ${viewW} ${viewH}`}
      role="group"
      aria-label={`Planta arquitectónica del piso ${floor}`}
      data-perspective="false"
    >
      <defs>
        <pattern id="hk-blueprint-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#dcd7c9" strokeWidth="0.6" />
        </pattern>
        <pattern id="hk-floor-planks" width="16" height="16" patternUnits="userSpaceOnUse">
          <line x1="16" y1="0" x2="16" y2="16" stroke="#7c6c58" strokeWidth="0.45" opacity="0.14" />
        </pattern>
        <pattern id="hk-special-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="10" stroke="#476271" strokeWidth="0.8" opacity="0.18" />
        </pattern>
        <pattern id="hk-corridor-tile" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#c7d5da" strokeWidth="0.7" />
        </pattern>
        <filter id="hk-building-shadow" x="-4%" y="-4%" width="108%" height="112%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#17292c" floodOpacity="0.12" />
        </filter>
      </defs>

      <rect x="0" y="0" width={viewW} height={viewH} fill="#f7f6f0" />
      <rect x="0" y="0" width={viewW} height={viewH} fill="url(#hk-blueprint-grid)" opacity="0.7" />

      <text x={MARGIN_X} y="25" fill="#3a474c" fontSize="11.5" fontWeight="700" letterSpacing="0.1em">
        {`HOTEL KARIM · ${floor === 1 ? 'PLANTA BAJA (PISO 1)' : 'PLANTA ALTA (PISO 2)'} · PLANTA 2D`}
      </text>
      <text x={viewW - MARGIN_X} y="25" textAnchor="end" fill="#5e6b6e" fontSize="10.8" fontWeight="600" letterSpacing="0.06em">
        {`${geometry.all.length} UNIDADES`}
      </text>

      <g transform={`translate(${wingOffsetX}, ${wingOffsetY})`}>
        <rect
          x={-compact.leftWidth}
          y="0"
          width={totalPlanW}
          height={BUILDING.height}
          rx="4"
          fill="#ffffff"
          filter="url(#hk-building-shadow)"
        />

        <CompactCommonAreas2D floor={floor} compact={compact} totalPlanW={totalPlanW} />

        <g pointerEvents="none">
          <rect x="0" y={BUILDING.corridorY} width={BUILDING.width} height={BUILDING.corridorDepth} fill="#ebf1f3" />
          <rect x="0" y={BUILDING.corridorY} width={BUILDING.width} height={BUILDING.corridorDepth} fill="url(#hk-corridor-tile)" />
          <line
            x1="28"
            y1={BUILDING.corridorY + BUILDING.corridorDepth / 2}
            x2={BUILDING.width - 96}
            y2={BUILDING.corridorY + BUILDING.corridorDepth / 2}
            stroke="#9fb5bd"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
          <rect x={BUILDING.width / 2 - 58} y={BUILDING.corridorY + 28} width="116" height="28" rx="4" fill="#ffffff" stroke="#b6c9d0" strokeWidth="1.1" />
          <text x={BUILDING.width / 2} y={BUILDING.corridorY + 46} textAnchor="middle" fill="#28424a" fontSize="11.5" fontWeight="700" letterSpacing="0.14em">
            PASILLO
          </text>
          <rect x={BUILDING.width - 92} y={BUILDING.corridorY + 26} width="78" height="32" rx="4" fill="#f7f5ef" stroke="#b9c3c6" strokeWidth="1.1" />
          <text x={BUILDING.width - 53} y={BUILDING.corridorY + 46} textAnchor="middle" fill="#3a474c" fontSize="11.2" fontWeight="750" letterSpacing="0.08em">
            {`PISO ${floor}`}
          </text>
        </g>

        {geometry.top.map(renderRoom)}
        {geometry.bottom.map(renderRoom)}

        <g pointerEvents="none">
          {geometry.top.slice(1).map((box) => (
            <line key={`tp-${box.room.id}`} x1={box.x} y1={0} x2={box.x} y2={BUILDING.corridorY} stroke="#303c40" strokeWidth={BUILDING.innerWall} />
          ))}
          {geometry.bottom.slice(1).map((box) => (
            <line key={`bp-${box.room.id}`} x1={box.x} y1={BUILDING.bottomRowY} x2={box.x} y2={BUILDING.height} stroke="#303c40" strokeWidth={BUILDING.innerWall} />
          ))}
          <line x1={0} y1={BUILDING.corridorY} x2={BUILDING.width} y2={BUILDING.corridorY} stroke="#2a3539" strokeWidth={BUILDING.corridorWall} />
          <line x1={0} y1={BUILDING.bottomRowY} x2={BUILDING.width} y2={BUILDING.bottomRowY} stroke="#2a3539" strokeWidth={BUILDING.corridorWall} />
          <line x1={0} y1={0} x2={0} y2={BUILDING.corridorY} stroke="#2a3539" strokeWidth={BUILDING.corridorWall} />
          <line x1={0} y1={BUILDING.bottomRowY} x2={0} y2={BUILDING.height} stroke="#2a3539" strokeWidth={BUILDING.corridorWall} />
          <rect x={-compact.leftWidth} y="0" width={totalPlanW} height={BUILDING.height} fill="none" stroke="#222b2e" strokeWidth={BUILDING.outerWall} rx="3" />
          {geometry.all.map((box) => (
            <g key={`open-${box.room.id}`}>
              <WindowGlazing2D box={box} />
              <DoorOpening2D box={box} />
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
}
