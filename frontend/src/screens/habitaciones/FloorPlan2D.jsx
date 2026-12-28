import { formatDate } from '../../utils/dates';
import { BUILDING } from './floorGeometry';
import { formatRoomAriaLabel, roomMatchesFilter } from './roomSignals';
import { roomName, roomNumber, roomStatus, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

const VIEW_W = 980;
const VIEW_H = 548;
const OFFSET_X = 30;
const OFFSET_Y = 44;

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

function Bath2D({ x, y, isBottom }) {
  const w = 44;
  const h = 54;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#e9eceb" stroke="#637075" strokeWidth="1.2" />
      <line x1={x} y1={y + 18} x2={x + w} y2={y + 18} stroke="#cfd7d9" strokeWidth="0.7" />
      <line x1={x} y1={y + 36} x2={x + w} y2={y + 36} stroke="#cfd7d9" strokeWidth="0.7" />
      <line x1={x + 22} y1={y} x2={x + 22} y2={y + h} stroke="#cfd7d9" strokeWidth="0.7" />
      <rect x={x + 4} y={isBottom ? y + 32 : y + 4} width="16" height="18" rx="2" fill="#f7f9f9" stroke="#7d8d94" strokeWidth="0.95" />
      <circle cx={x + 12} cy={isBottom ? y + 41 : y + 13} r="2" fill="#7d8d94" />
      <rect x={x + 26} y={isBottom ? y + 35 : y + 5} width="13" height="14" rx="5.5" fill="#ffffff" stroke="#7d8d94" strokeWidth="0.95" />
      <rect x={x + 25} y={isBottom ? y + 6 : y + 34} width="15" height="14" rx="2" fill="#ffffff" stroke="#7d8d94" strokeWidth="0.95" />
      <ellipse cx={x + 32.5} cy={isBottom ? y + 13 : y + 41} rx="4.5" ry="3.5" fill="#e2ebee" stroke="#7d8d94" strokeWidth="0.8" />
    </g>
  );
}

function SpecialInterior2D({ room, x, y, w, isBottom }) {
  const topY = isBottom ? y + 106 : y + 16;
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
  const shelfW = Math.max(42, (w - 30) / 2);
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
  const { room, row, x, y, w, h } = box;
  const isBottom = row === 'bottom';
  if (status === 'special') {
    return <SpecialInterior2D room={room} x={x} y={y} w={w} isBottom={isBottom} />;
  }

  const guests = Math.max(0, room.cantidad_huespedes || 0);
  const capacity = Math.max(1, room.capacidad || 2);
  const isLarge = room.tipo === 'grande' || capacity >= 3;
  const interiorTop = isBottom ? y + h - 80 : y + 14;
  const bathY = isBottom ? y + h - 66 : y + 12;
  const bedH = 66;
  const lampLit = status === 'occupied' && guests > 0;
  const availLeft = x + 56;
  const availW = w - 66;

  return (
    <g>
      <Bath2D x={x + 8} y={bathY} isBottom={isBottom} />
      {isLarge ? (
        capacity >= 4 ? (
          <>
            <Bed2D
              x={availLeft + 4}
              y={interiorTop}
              w={Math.min(46, Math.floor((availW - 22) / 2))}
              h={bedH}
              pillows={2}
              activePillows={Math.max(0, Math.min(2, guests - 2))}
              colors={colors}
              headboardAtBottom={isBottom}
            />
            <g>
              <rect
                x={availLeft + availW / 2 - 7}
                y={isBottom ? interiorTop + bedH - 16 : interiorTop + 3}
                width="14"
                height="14"
                rx="2"
                fill="#ebe2d5"
                stroke="#6b7478"
                strokeWidth="0.95"
              />
              <circle
                cx={availLeft + availW / 2}
                cy={isBottom ? interiorTop + bedH - 9 : interiorTop + 10}
                r="3.2"
                fill={lampLit ? '#f4a24c' : '#fffdf8'}
                stroke={lampLit ? '#a75218' : '#7d878c'}
                strokeWidth="0.85"
              />
            </g>
            <Bed2D
              x={x + w - 10 - Math.min(46, Math.floor((availW - 22) / 2))}
              y={interiorTop}
              w={Math.min(46, Math.floor((availW - 22) / 2))}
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
              x={availLeft + 4}
              y={interiorTop + 2}
              w={Math.min(32, Math.floor((availW - 18) * 0.42))}
              h={bedH - 4}
              pillows={1}
              activePillows={Math.max(0, Math.min(1, guests - 2))}
              colors={colors}
              headboardAtBottom={isBottom}
            />
            <Bed2D
              x={x + w - 10 - Math.min(44, Math.floor((availW - 18) * 0.56))}
              y={interiorTop}
              w={Math.min(44, Math.floor((availW - 18) * 0.56))}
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
            x={availLeft + 6}
            y={isBottom ? interiorTop + bedH - 17 : interiorTop + 3}
            width="15"
            height="15"
            rx="2"
            fill="#ebe2d5"
            stroke="#6b7478"
            strokeWidth="0.95"
          />
          <circle
            cx={availLeft + 13.5}
            cy={isBottom ? interiorTop + bedH - 9.5 : interiorTop + 10.5}
            r="3.4"
            fill={lampLit ? '#f4a24c' : '#fffdf8'}
            stroke={lampLit ? '#a75218' : '#7d878c'}
            strokeWidth="0.85"
          />
          <Bed2D
            x={availLeft + 26}
            y={interiorTop}
            w={Math.min(54, Math.max(40, availW - 30))}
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
  const plateW = w - 16;
  const plateH = 56;
  const plateX = x + 8;
  const plateY = row === 'top' ? y + 106 : y + 30;
  const isSpecial = status === 'special';
  const occText = isSpecial ? '' : `${room.cantidad_huespedes}/${room.capacidad}`;

  // Use compact glyph pills when BOTH signals coexist on a standard-width room so company text never collides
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
      <text
        x={plateX + 49}
        y={plateY + 20}
        fill={colors.accent}
        fontSize="10.4"
        fontWeight="700"
      >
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
  const { row, doorX, doorY, doorWidth } = box;
  const half = doorWidth / 2;
  const xStart = doorX - half;
  const xEnd = doorX + half;
  const leafLen = doorWidth * 0.92;
  const dir = row === 'top' ? -1 : 1;
  const arcEndX = xStart + leafLen * 0.88;
  const arcEndY = doorY + dir * leafLen * 0.48;
  const sweepFlag = row === 'top' ? 1 : 0;

  return (
    <g pointerEvents="none">
      <rect x={xStart} y={doorY - 3.5} width={doorWidth} height="7" fill="#eef2f3" />
      <path
        d={`M ${xEnd} ${doorY} A ${leafLen} ${leafLen} 0 0 ${sweepFlag} ${arcEndX} ${arcEndY}`}
        fill="none"
        stroke="#7a8990"
        strokeWidth="0.95"
        strokeDasharray="2.5 2.5"
      />
      <line x1={xStart} y1={doorY} x2={arcEndX} y2={arcEndY} stroke="#3c4b52" strokeWidth="2.1" strokeLinecap="round" />
    </g>
  );
}

function WindowGlazing2D({ box }) {
  const { room, row, x, y, w, h } = box;
  if (room.uso_interno) return null;
  const winW = Math.min(72, w * 0.44);
  const wx = x + (w - winW) / 2;
  const wy = row === 'top' ? y : y + h;
  return (
    <g pointerEvents="none">
      <rect x={wx} y={wy - 4} width={winW} height="8" fill="#d9edf5" stroke="#36464d" strokeWidth="1.1" />
      <line x1={wx + 2} y1={wy} x2={wx + winW - 2} y2={wy} stroke="#6ea5bc" strokeWidth="1.2" />
      <line x1={wx + winW / 2} y1={wy - 4} x2={wx + winW / 2} y2={wy + 4} stroke="#36464d" strokeWidth="1.1" />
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
      xPct: ((OFFSET_X + x + w / 2) / VIEW_W) * 100,
      yPct: ((OFFSET_Y + y + (row === 'top' ? h * 0.55 : h * 0.45)) / VIEW_H) * 100,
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
        <rect
          x={x + 2}
          y={y + 2}
          width={w - 4}
          height={h - 4}
          fill={colors.floor}
          className={styles.svgRoomFloor}
        />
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
        {/* Selection / highlight ring inset cleanly inside the walls */}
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
        {/* Distinct keyboard focus ring (visible even when already selected) */}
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
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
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

      <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="#f7f6f0" />
      <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#hk-blueprint-grid)" opacity="0.7" />

      <text x={OFFSET_X} y="27" fill="#3a474c" fontSize="11.5" fontWeight="700" letterSpacing="0.1em">
        {`HOTEL KARIM · PISO ${floor} · PLANTA 2D`}
      </text>
      <text x={VIEW_W - OFFSET_X} y="27" textAnchor="end" fill="#5e6b6e" fontSize="10.8" fontWeight="600" letterSpacing="0.06em">
        {`${geometry.all.length} UNIDADES`}
      </text>

      <g transform={`translate(${OFFSET_X}, ${OFFSET_Y})`}>
        <rect x="0" y="0" width={BUILDING.width} height={BUILDING.height} rx="4" fill="#ffffff" filter="url(#hk-building-shadow)" />

        <g pointerEvents="none">
          <rect x="0" y={BUILDING.corridorY} width={BUILDING.width} height={BUILDING.corridorDepth} fill="#ebf1f3" />
          <rect x="0" y={BUILDING.corridorY} width={BUILDING.width} height={BUILDING.corridorDepth} fill="url(#hk-corridor-tile)" />
          <line
            x1="108"
            y1={BUILDING.corridorY + BUILDING.corridorDepth / 2}
            x2={BUILDING.width - 108}
            y2={BUILDING.corridorY + BUILDING.corridorDepth / 2}
            stroke="#9fb5bd"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
          <g transform={`translate(14, ${BUILDING.corridorY + 14})`}>
            <rect x="0" y="0" width="76" height="60" rx="3" fill="#e1eaed" stroke="#627c87" strokeWidth="1.2" />
            {[10, 20, 30, 40, 50, 60].map((sx) => (
              <line key={sx} x1={sx} y1="2" x2={sx} y2="58" stroke="#7d95a0" strokeWidth="1" />
            ))}
            <path d="M 10 30 H 62 M 54 23 L 62 30 L 54 37" fill="none" stroke="#174953" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <text x="38" y="53" textAnchor="middle" fill="#174953" fontSize="8.2" fontWeight="700" letterSpacing="0.08em">
              ACCESO
            </text>
          </g>
          <rect x={BUILDING.width / 2 - 58} y={BUILDING.corridorY + 30} width="116" height="28" rx="4" fill="#ffffff" stroke="#b6c9d0" strokeWidth="1.1" />
          <text x={BUILDING.width / 2} y={BUILDING.corridorY + 48} textAnchor="middle" fill="#28424a" fontSize="11.5" fontWeight="700" letterSpacing="0.14em">
            PASILLO
          </text>
          <rect x={BUILDING.width - 96} y={BUILDING.corridorY + 28} width="80" height="32" rx="4" fill="#f7f5ef" stroke="#b9c3c6" strokeWidth="1.1" />
          <text x={BUILDING.width - 56} y={BUILDING.corridorY + 48} textAnchor="middle" fill="#3a474c" fontSize="11.5" fontWeight="750" letterSpacing="0.08em">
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
          <rect x="0" y="0" width={BUILDING.width} height={BUILDING.height} fill="none" stroke="#222b2e" strokeWidth={BUILDING.outerWall} rx="3" />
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
