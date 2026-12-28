import styles from './Habitaciones.module.css';

const paletteByStatus = {
  available: {
    blanket: '#cf956c',
    blanketShade: '#a66b44',
    fold: '#f5dec9',
    pillow: '#fffdf9',
    pillowActive: '#fffdf9',
    pillowBorder: '#c7b298',
    wood: '#7e563b',
    woodLight: '#aa7d5d',
  },
  occupied: {
    blanket: '#c76429',
    blanketShade: '#964313',
    fold: '#f6c59e',
    pillow: '#fff7ee',
    pillowActive: '#ffdfbc',
    pillowBorder: '#c48152',
    wood: '#72482e',
    woodLight: '#9e6c4b',
  },
  cleaning: {
    blanket: '#5f96bd',
    blanketShade: '#3e7196',
    fold: '#d7ebf9',
    pillow: '#f7fbff',
    pillowActive: '#e6f3fc',
    pillowBorder: '#84acc9',
    wood: '#745e4e',
    woodLight: '#9b8372',
  },
  maintenance: {
    blanket: '#937b88',
    blanketShade: '#6f5865',
    fold: '#dcd0d6',
    pillow: '#f4eff2',
    pillowActive: '#e6dde2',
    pillowBorder: '#a3919b',
    wood: '#6f6064',
    woodLight: '#918185',
  },
  special: {
    blanket: '#7ea6b8',
    blanketShade: '#5d8394',
    fold: '#d9e8ef',
    pillow: '#f3f8fa',
    pillowActive: '#f3f8fa',
    pillowBorder: '#8daab7',
    wood: '#6d7a80',
    woodLight: '#8e9ba1',
  },
};

function Bed({ x, y, width, height, pillows, activePillows, colors, lampLit, headboardAtBottom }) {
  const headH = 6.5;
  const headY = headboardAtBottom ? y + height - headH : y;
  const mattressY = headboardAtBottom ? y : y + headH - 1;
  const mattressH = height - headH + 1;
  const pillowY = headboardAtBottom ? y + height - headH - 10.5 : y + headH + 2;
  const blanketY = headboardAtBottom ? y + 2 : y + headH + 13.5;
  const blanketH = Math.max(14, mattressH - 15.5);
  const foldY = headboardAtBottom ? blanketY + blanketH - 5 : blanketY;
  const pillowGap = 3;
  const pillowW = (width - 6 - pillowGap * (pillows - 1)) / pillows;

  return (
    <g>
      <rect x={x + 2.5} y={y + 3.5} width={width} height={height} rx="4" fill="#322114" opacity="0.26" />
      <rect x={x} y={y} width={width} height={height} rx="3.5" fill={colors.wood} />
      <rect x={x + 1.5} y={mattressY + 1} width={width - 3} height={mattressH - 2.5} rx="2.5" fill="#fffaf3" stroke="#d5c3ac" strokeWidth="0.9" />
      <rect x={x - 1} y={headY} width={width + 2} height={headH} rx="2" fill={colors.wood} />
      <rect x={x} y={headY + 1.2} width={width} height="2" rx="1" fill={colors.woodLight} opacity="0.72" />
      {Array.from({ length: pillows }, (_, idx) => {
        const px = x + 3 + idx * (pillowW + pillowGap);
        const occupied = idx < activePillows;
        return (
          <g key={idx}>
            <rect
              x={px}
              y={pillowY}
              width={pillowW}
              height="8.5"
              rx="2.5"
              fill={occupied ? colors.pillowActive : colors.pillow}
              stroke={colors.pillowBorder}
              strokeWidth="0.9"
            />
            {occupied && (
              <line
                x1={px + 2.5}
                y1={pillowY + 4.3}
                x2={px + pillowW - 2.5}
                y2={pillowY + 4.3}
                stroke="#b05f28"
                strokeWidth="1.1"
                strokeLinecap="round"
                opacity="0.62"
              />
            )}
          </g>
        );
      })}
      <rect x={x + 2} y={blanketY} width={width - 4} height={blanketH} rx="2.5" fill={colors.blanket} />
      <rect
        x={x + 2}
        y={headboardAtBottom ? blanketY : blanketY + blanketH - 6.5}
        width={width - 4}
        height="6.5"
        rx="2"
        fill={colors.blanketShade}
        opacity="0.52"
      />
      <rect x={x + 2} y={foldY} width={width - 4} height="5" rx="1.2" fill={colors.fold} />
      {lampLit && (
        <circle
          cx={x + width / 2}
          cy={headboardAtBottom ? y + height - 2 : y + 2}
          r="11"
          fill="#ffab5e"
          opacity="0.22"
        />
      )}
    </g>
  );
}

function Nightstand({ x, y, lampLit, colors }) {
  return (
    <g>
      <rect x={x + 1.5} y={y + 2} width="11" height="11" rx="2" fill="#322114" opacity="0.22" />
      <rect x={x} y={y} width="11" height="11" rx="2" fill={colors.wood} />
      <rect x={x + 1.3} y={y + 1.3} width="8.4" height="8.4" rx="1.2" fill={colors.woodLight} />
      {lampLit && <circle cx={x + 5.5} cy={y + 5.5} r="9.5" fill="#ff9a38" opacity="0.38" />}
      <circle
        cx={x + 5.5}
        cy={y + 5.5}
        r="2.9"
        fill={lampLit ? '#fff4d1' : '#f2ebe1'}
        stroke={lampLit ? '#e27420' : '#968270'}
        strokeWidth="0.9"
      />
    </g>
  );
}

function BathCorner({ x, y, isBottom }) {
  return (
    <g opacity="0.88">
      <rect x={x} y={y} width="32" height="36" rx="2.5" fill="#e9e2d6" stroke="#c3b4a0" strokeWidth="0.9" />
      <line x1={x} y1={y + 12} x2={x + 32} y2={y + 12} stroke="#d4c7b5" strokeWidth="0.6" />
      <line x1={x} y1={y + 24} x2={x + 32} y2={y + 24} stroke="#d4c7b5" strokeWidth="0.6" />
      <line x1={x + 16} y1={y} x2={x + 16} y2={y + 36} stroke="#d4c7b5" strokeWidth="0.6" />
      <rect x={x + 4} y={isBottom ? y + 20 : y + 4} width="11" height="11" rx="2" fill="#f9f7f3" stroke="#9eaeb5" strokeWidth="0.9" />
      <circle cx={x + 9.5} cy={isBottom ? y + 25.5 : y + 9.5} r="1.6" fill="#7c96a3" />
      <rect x={x + 19} y={isBottom ? y + 23 : y + 4} width="9" height="8" rx="4" fill="#ffffff" stroke="#a6b5bc" strokeWidth="0.9" />
    </g>
  );
}

function StorageInterior({ isBottom }) {
  const topY = isBottom ? 14 : 8;
  return (
    <g>
      <rect x="6" y={topY + 2} width="54" height="22" rx="2.5" fill="#1e323d" opacity="0.2" />
      <rect x="4" y={topY} width="54" height="22" rx="2.5" fill="#5e7785" stroke="#3c525e" strokeWidth="1" />
      <rect x="8" y={topY + 4} width="14" height="14" rx="1.5" fill="#d9be98" stroke="#8c6e47" strokeWidth="0.9" />
      <rect x="25" y={topY + 4} width="13" height="14" rx="1.5" fill="#eef4f7" stroke="#7a94a2" strokeWidth="0.9" />
      <rect x="41" y={topY + 4} width="13" height="14" rx="1.5" fill="#cca579" stroke="#82613b" strokeWidth="0.9" />

      <rect x="74" y={topY + 2} width="58" height="36" rx="2.5" fill="#1e323d" opacity="0.2" />
      <rect x="72" y={topY} width="58" height="36" rx="2.5" fill="#698290" stroke="#3c525e" strokeWidth="1" />
      <rect x="76" y={topY + 4} width="16" height="13" rx="1.5" fill="#e8ddc8" stroke="#907c5a" strokeWidth="0.9" />
      <rect x="95" y={topY + 4} width="14" height="13" rx="1.5" fill="#d2b188" stroke="#82613b" strokeWidth="0.9" />
      <rect x="112" y={topY + 4} width="14" height="13" rx="1.5" fill="#f1f6f8" stroke="#7c96a3" strokeWidth="0.9" />
      <rect x="76" y={topY + 20} width="22" height="12" rx="1.5" fill="#c99f72" stroke="#7c5c39" strokeWidth="0.9" />
      <rect x="101" y={topY + 20} width="25" height="12" rx="1.5" fill="#e2e9ed" stroke="#738d9b" strokeWidth="0.9" />
    </g>
  );
}

function BoilerInterior({ isBottom }) {
  const cy = isBottom ? 31 : 29;
  const pipeY = isBottom ? 51 : 9;
  return (
    <g>
      <path d={`M 14 ${pipeY} H 124`} stroke="#c9653c" strokeWidth="3.2" strokeLinecap="round" />
      <path d={`M 18 ${pipeY + (isBottom ? -6 : 6)} H 124`} stroke="#2f7ea3" strokeWidth="3" strokeLinecap="round" />

      <rect x="14" y={isBottom ? 12 : 22} width="26" height="22" rx="2.5" fill="#c6d5dc" stroke="#5a7482" strokeWidth="1.1" />
      <line x1="18" y1={isBottom ? 17 : 27} x2="36" y2={isBottom ? 17 : 27} stroke="#5a7482" strokeWidth="1.3" />
      <line x1="18" y1={isBottom ? 22 : 32} x2="36" y2={isBottom ? 22 : 32} stroke="#5a7482" strokeWidth="1.3" />
      <line x1="18" y1={isBottom ? 27 : 37} x2="36" y2={isBottom ? 27 : 37} stroke="#5a7482" strokeWidth="1.3" />

      <circle cx="96" cy={cy + 3} r="20" fill="#1d303b" opacity="0.26" />
      <circle cx="94" cy={cy} r="19.5" fill="#cedce4" stroke="#476271" strokeWidth="1.5" />
      <circle cx="94" cy={cy} r="14.5" fill="#edf4f7" stroke="#85a0ad" strokeWidth="1" />
      <circle cx="88.5" cy={cy - 4.5} r="5.5" fill="#ffffff" opacity="0.82" />
      <circle cx="94" cy={cy} r="3.8" fill="#476271" />
      <circle cx="94" cy={cy} r="1.5" fill="#e26e37" />

      <circle cx="58" cy={cy + 2} r="9.5" fill="#1d303b" opacity="0.2" />
      <circle cx="56" cy={cy} r="9" fill="#d9e4ea" stroke="#53707f" strokeWidth="1.2" />
      <circle cx="56" cy={cy} r="3" fill="#2f7ea3" />
    </g>
  );
}

function StatusProp({ status, x, y }) {
  if (status === 'cleaning') {
    return (
      <g>
        <rect x={x + 1.5} y={y + 2} width="20" height="14" rx="3" fill="#1f3b4d" opacity="0.22" />
        <rect x={x} y={y} width="20" height="14" rx="3" fill="#ebf6fd" stroke="#27628d" strokeWidth="1.1" />
        <line x1={x + 4} y1={y + 5} x2={x + 16} y2={y + 5} stroke="#27628d" strokeWidth="1.5" strokeLinecap="round" />
        <line x1={x + 4} y1={y + 9.5} x2={x + 14} y2={y + 9.5} stroke="#5f97be" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    );
  }
  if (status === 'maintenance') {
    return (
      <g>
        <polygon points={`${x + 10},${y} ${x + 19},${y + 15} ${x + 1},${y + 15}`} fill="#df7a34" stroke="#5e3d4c" strokeWidth="1.1" />
        <line x1={x + 5.5} y1={y + 9.5} x2={x + 14.5} y2={y + 9.5} stroke="#fff8ef" strokeWidth="1.7" />
      </g>
    );
  }
  return null;
}

export default function RoomInterior({ room, status, row }) {
  const isBottom = row === 'bottom';
  const isLarge = room.tipo === 'grande';
  const width = isLarge ? 196 : 140;
  const height = 62;
  const colors = paletteByStatus[status] || paletteByStatus.available;
  const windowY = isBottom ? height - 5 : 1;
  const lightY = isBottom ? height - 20 : 5;
  const bedY = isBottom ? 6 : 9;
  const guests = Math.max(0, room.cantidad_huespedes || 0);
  const capacity = Math.max(1, room.capacidad || 2);
  const lampLit = status === 'occupied' && guests > 0;

  return (
    <div className={styles.roomFurniture} aria-hidden="true">
      <svg
        className={styles.roomScene}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio={isBottom ? 'xMidYMax meet' : 'xMidYMin meet'}
      >
        {status !== 'special' && (
          <>
            <rect
              x={width * 0.14}
              y={lightY}
              width={width * 0.72}
              height="16"
              rx="4"
              fill="#fff8e8"
              opacity={status === 'maintenance' ? '0.18' : '0.44'}
            />
            <rect x={width * 0.22} y={windowY} width={width * 0.56} height="4" rx="1.5" fill="#9bc2d4" stroke="#6c8b9b" strokeWidth="0.9" />
            <line x1={width * 0.5} y1={windowY} x2={width * 0.5} y2={windowY + 4} stroke="#f7f0e6" strokeWidth="1.2" />
          </>
        )}

        {status === 'special' ? (
          room.numero === 4 ? <BoilerInterior isBottom={isBottom} /> : <StorageInterior isBottom={isBottom} />
        ) : isLarge || capacity >= 3 ? (
          <g>
            <BathCorner x={6} y={isBottom ? 16 : 10} isBottom={isBottom} />
            {capacity >= 4 ? (
              <>
                <Bed
                  x={width - 110}
                  y={bedY}
                  width={42}
                  height={46}
                  pillows={2}
                  activePillows={Math.max(0, Math.min(2, guests - 2))}
                  colors={colors}
                  lampLit={lampLit && guests > 2}
                  headboardAtBottom={isBottom}
                />
                <Nightstand
                  x={width - 64}
                  y={isBottom ? bedY + 34 : bedY + 2}
                  lampLit={lampLit}
                  colors={colors}
                />
                <Bed
                  x={width - 49}
                  y={bedY}
                  width={42}
                  height={46}
                  pillows={2}
                  activePillows={Math.min(2, guests)}
                  colors={colors}
                  lampLit={lampLit}
                  headboardAtBottom={isBottom}
                />
              </>
            ) : (
              <>
                <Bed
                  x={width - 96}
                  y={bedY + 1}
                  width={29}
                  height={44}
                  pillows={1}
                  activePillows={Math.max(0, Math.min(1, guests - 2))}
                  colors={colors}
                  lampLit={lampLit && guests > 2}
                  headboardAtBottom={isBottom}
                />
                <Nightstand
                  x={width - 63}
                  y={isBottom ? bedY + 34 : bedY + 2}
                  lampLit={lampLit}
                  colors={colors}
                />
                <Bed
                  x={width - 48}
                  y={bedY}
                  width={41}
                  height={46}
                  pillows={2}
                  activePillows={Math.min(2, guests)}
                  colors={colors}
                  lampLit={lampLit}
                  headboardAtBottom={isBottom}
                />
              </>
            )}
            <StatusProp status={status} x={45} y={isBottom ? 26 : 20} />
          </g>
        ) : (
          <g>
            <BathCorner x={6} y={isBottom ? 16 : 10} isBottom={isBottom} />
            <Nightstand
              x={width - 66}
              y={isBottom ? bedY + 34 : bedY + 2}
              lampLit={lampLit}
              colors={colors}
            />
            <Bed
              x={width - 51}
              y={bedY}
              width={44}
              height={46}
              pillows={Math.min(2, capacity)}
              activePillows={Math.min(2, guests)}
              colors={colors}
              lampLit={lampLit}
              headboardAtBottom={isBottom}
            />
            <StatusProp status={status} x={44} y={isBottom ? 24 : 22} />
          </g>
        )}
      </svg>
    </div>
  );
}
