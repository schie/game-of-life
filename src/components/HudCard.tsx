import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Controls } from './Controls';
import { HistoryChart } from './HistoryChart';

type HistoryPoint = { generation: number; alive: number };

type Props = {
  generation: number;
  aliveCount: number;
  history: HistoryPoint[];
  running: boolean;
  onToggleRunning: () => void;
  onStep: () => void;
  onRandomize: () => void;
  onClear: () => void;
  speed: number;
  onSpeedChange: (val: number) => void;
  density: number;
  onDensityChange: (val: number) => void;
};

type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export function HudCard({
  generation,
  aliveCount,
  history,
  running,
  onToggleRunning,
  onStep,
  onRandomize,
  onClear,
  speed,
  onSpeedChange,
  density,
  onDensityChange,
}: Props) {
  const hudRef = useRef<HTMLDivElement | null>(null);
  const hudSizeRef = useRef({ width: 0, height: 0 });
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const dragPointerIdRef = useRef<number | null>(null);
  const [corner, setCorner] = useState<Corner>('top-left');
  const [dragging, setDragging] = useState(false);
  const [floatingPos, setFloatingPos] = useState<{ x: number; y: number } | null>(null);

  const snapCorner = (x: number, y: number): Corner => {
    const vert = y < window.innerHeight / 2 ? 'top' : 'bottom';
    const horiz = x < window.innerWidth / 2 ? 'left' : 'right';
    return `${vert}-${horiz}` as Corner;
  };

  const handlePointerMove = (event: PointerEvent | ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging || dragPointerIdRef.current !== event.pointerId) return;
    const margin = 12;
    const { width, height } = hudSizeRef.current;
    const nextX = event.clientX - dragOffsetRef.current.x;
    const nextY = event.clientY - dragOffsetRef.current.y;
    const clampedX = Math.min(Math.max(nextX, margin), window.innerWidth - width - margin);
    const clampedY = Math.min(Math.max(nextY, margin), window.innerHeight - height - margin);
    setFloatingPos({ x: clampedX, y: clampedY });
  };

  const endDrag = (event?: PointerEvent | ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    dragPointerIdRef.current = null;
    if (event) {
      const rect = hudRef.current?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width / 2 : event.clientX;
      const centerY = rect ? rect.top + rect.height / 2 : event.clientY;
      setCorner(snapCorner(centerX, centerY));
    }
    setFloatingPos(null);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', endDrag as (ev: PointerEvent) => void);
    window.removeEventListener('pointercancel', endDrag as (ev: PointerEvent) => void);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('button, input, a, label')) return;
    const rect = hudRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    dragPointerIdRef.current = event.pointerId;
    dragOffsetRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    hudSizeRef.current = { width: rect.width, height: rect.height };
    setDragging(true);
    setFloatingPos({ x: rect.left, y: rect.top });
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', endDrag as (ev: PointerEvent) => void);
    window.addEventListener('pointercancel', endDrag as (ev: PointerEvent) => void);
  };

  useEffect(() => {
    return () => endDrag();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cornerStyles: Record<Corner, React.CSSProperties> = {
    'top-left': { top: 18, left: 18, right: 'auto', bottom: 'auto' },
    'top-right': { top: 18, right: 18, left: 'auto', bottom: 'auto' },
    'bottom-left': { bottom: 18, left: 18, right: 'auto', top: 'auto' },
    'bottom-right': { bottom: 18, right: 18, left: 'auto', top: 'auto' },
  };

  const hudStyle: React.CSSProperties =
    dragging && floatingPos ? { top: floatingPos.y, left: floatingPos.x } : cornerStyles[corner];

  return (
    <div
      className={`absolute z-10 grid w-full max-w-xl gap-3 rounded-2xl border border-base-300/60 bg-base-200/80 p-5 shadow-2xl backdrop-blur-md select-none ${
        dragging ? 'transition-none' : 'transition-[top,right,bottom,left] duration-200 ease-out'
      }`}
      ref={hudRef}
      style={{ ...hudStyle, touchAction: 'none', cursor: dragging ? 'grabbing' : 'grab' }}
      onPointerDown={handlePointerDown}
    >
      <header className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">Infinite Game of Life</h1>
          <p className="max-w-xl text-sm text-slate-300">
            Pause to paint, pan/zoom to explore, and resume to watch the patterns ripple across an
            unbounded grid.
          </p>
        </div>
      </header>

      <HistoryChart history={history} generation={generation} alive={aliveCount} />

      <Controls
        running={running}
        onToggleRunning={onToggleRunning}
        onStep={onStep}
        onRandomize={onRandomize}
        onClear={onClear}
        speed={speed}
        onSpeedChange={onSpeedChange}
        density={density}
        onDensityChange={onDensityChange}
      />

      <p className="text-sm text-slate-400">
        Rules: a live cell survives with 2–3 neighbors, births happen with exactly 3. Pan, zoom, and
        paint anywhere—there are no edges.
      </p>
    </div>
  );
}
