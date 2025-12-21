import { useCallback, useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { HudCard } from './components/HudCard';
import {
  CELL_SIZE,
  type Bounds,
  type LiveCell,
  type WorkerMessage,
  type WorkerResponse,
} from './lifeTypes';

const INITIAL_DENSITY = 0.32;
const INITIAL_SPEED = 140;
const VIEWBOX_WIDTH = 1400;
const VIEWBOX_HEIGHT = 900;
const HISTORY_LENGTH = 400;
const VERTEX_SRC = `
  attribute vec2 a_position;
  uniform vec2 u_translate;
  uniform float u_scale;
  uniform vec2 u_canvasSize;
  uniform float u_cellSize;
  uniform float u_padding;
  void main() {
    float wx = a_position.x * u_cellSize;
    float wy = a_position.y * u_cellSize;
    float sx = (wx * u_scale + u_translate.x) / u_canvasSize.x * 2.0 - 1.0;
    float sy = (wy * u_scale + u_translate.y) / u_canvasSize.y * 2.0 - 1.0;
    gl_Position = vec4(sx, -sy, 0.0, 1.0);
    gl_PointSize = (u_cellSize - u_padding) * u_scale;
  }
`;
const FRAG_SRC = `
  precision mediump float;
  uniform float u_corner;
  void main() {
    vec2 q = abs(gl_PointCoord - 0.5) - vec2(0.5 - u_corner);
    float dist = length(max(q, 0.0));
    if (dist > u_corner) {
      discard;
    }
    gl_FragColor = vec4(0.133, 0.827, 0.933, 1.0);
  }
`;

function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderRef = useRef<((cells: LiveCell[]) => void) | null>(null);
  const timerRef = useRef<d3.Timer | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const speedRef = useRef(INITIAL_SPEED);
  const runningRef = useRef(true);
  const drawingRef = useRef(false);
  const paintValueRef = useRef<0 | 1>(1);
  const zoomRef = useRef(d3.zoomIdentity);
  const cellsRef = useRef<LiveCell[]>([]);
  const [running, setRunning] = useState(true);
  runningRef.current = running;
  const [generation, setGeneration] = useState(0);
  const [density, setDensity] = useState(INITIAL_DENSITY);
  const [speed, setSpeed] = useState(INITIAL_SPEED);
  speedRef.current = speed;
  const [aliveCount, setAliveCount] = useState(0);
  const [history, setHistory] = useState<Array<{ generation: number; alive: number }>>([]);

  const sendToWorker = useCallback((message: WorkerMessage) => {
    workerRef.current?.postMessage(message);
  }, []);

  useEffect(() => {
    const worker = new Worker(new URL('./lifeWorker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    const handleMessage = (event: MessageEvent<WorkerResponse>) => {
      const { cells, generation: gen, alive } = event.data;
      cellsRef.current = cells;
      setGeneration(gen);
      setAliveCount(alive);
      setHistory((prev) => {
        const next = [...prev, { generation: gen, alive }];
        return next.slice(-HISTORY_LENGTH);
      });
      renderRef.current?.(cells);
    };

    worker.addEventListener('message', handleMessage);
    worker.postMessage({ type: 'init', payload: { density: INITIAL_DENSITY } });

    return () => {
      timerRef.current?.stop();
      worker.removeEventListener('message', handleMessage);
      worker.terminate();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const gl = canvas.getContext('webgl');
    if (!gl) return undefined;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      return shader;
    };

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX_SRC));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(program);
    gl.useProgram(program);

    const positionLoc = gl.getAttribLocation(program, 'a_position');
    const translateLoc = gl.getUniformLocation(program, 'u_translate');
    const scaleLoc = gl.getUniformLocation(program, 'u_scale');
    const canvasSizeLoc = gl.getUniformLocation(program, 'u_canvasSize');
    const cellSizeLoc = gl.getUniformLocation(program, 'u_cellSize');
    const paddingLoc = gl.getUniformLocation(program, 'u_padding');
    const cornerLoc = gl.getUniformLocation(program, 'u_corner');

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    const draw = (cells: LiveCell[]) => {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (cells.length === 0) return;
      const data = new Float32Array(cells.length * 2);
      for (let i = 0; i < cells.length; i += 1) {
        data[i * 2] = cells[i].x;
        data[i * 2 + 1] = cells[i].y;
      }
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.uniform2f(translateLoc, zoomRef.current.x, zoomRef.current.y);
      gl.uniform1f(scaleLoc, zoomRef.current.k);
      gl.uniform2f(canvasSizeLoc, canvas.width, canvas.height);
      gl.uniform1f(cellSizeLoc, CELL_SIZE);
      gl.uniform1f(paddingLoc, 1.0);
      gl.uniform1f(cornerLoc, 0.18);
      gl.drawArrays(gl.POINTS, 0, cells.length);
    };

    renderRef.current = draw;
    draw(cellsRef.current);

    const zoomBehavior = d3
      .zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.2, 4])
      .translateExtent([
        [-1e6, -1e6],
        [1e6, 1e6],
      ])
      .on('zoom', (event) => {
        zoomRef.current = event.transform;
        draw(cellsRef.current);
      });

    const initialTransform = d3.zoomIdentity.translate(VIEWBOX_WIDTH / 2, VIEWBOX_HEIGHT / 2);
    zoomRef.current = initialTransform;
    d3.select(canvas).call(zoomBehavior).call(zoomBehavior.transform, initialTransform);

    const pointerToCell = (event: PointerEvent) => {
      const [px, py] = d3.pointer(event, canvas);
      const [boardX, boardY] = zoomRef.current.invert([px, py]);
      return {
        col: Math.floor(boardX / CELL_SIZE),
        row: Math.floor(boardY / CELL_SIZE),
      };
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (runningRef.current) return;
      const cell = pointerToCell(event);
      if (!cell) return;
      event.preventDefault();
      paintValueRef.current = event.altKey || event.button === 2 ? 0 : 1;
      drawingRef.current = true;
      sendToWorker({
        type: 'paint',
        payload: { row: cell.row, col: cell.col, value: paintValueRef.current },
      });
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!drawingRef.current || runningRef.current) return;
      const cell = pointerToCell(event);
      if (!cell) return;
      sendToWorker({
        type: 'paint',
        payload: { row: cell.row, col: cell.col, value: paintValueRef.current },
      });
    };

    const handlePointerUp = () => {
      drawingRef.current = false;
    };

    d3.select(canvas)
      .on('pointerdown', handlePointerDown as (event: unknown) => void)
      .on('pointermove', handlePointerMove as (event: unknown) => void)
      .on('pointerup', handlePointerUp as (event: unknown) => void)
      .on('pointerleave', handlePointerUp as (event: unknown) => void)
      .on('contextmenu', (event) => event.preventDefault());

    return () => {
      timerRef.current?.stop();
      window.removeEventListener('resize', resize);
      d3.select(canvas)
        .on('pointerdown', null)
        .on('pointermove', null)
        .on('pointerup', null)
        .on('pointerleave', null)
        .on('contextmenu', null);
    };
  }, [sendToWorker]);

  useEffect(() => {
    timerRef.current?.stop();
    if (!running || !workerRef.current) return undefined;

    timerRef.current = d3.interval(() => {
      sendToWorker({ type: 'step' });
    }, speedRef.current);

    return () => timerRef.current?.stop();
  }, [running, sendToWorker, speed]);

  const getViewportBounds = useCallback((): Bounds | undefined => {
    const canvasEl = canvasRef.current;
    if (!canvasEl) return undefined;
    const rect = canvasEl.getBoundingClientRect();
    const topLeft = zoomRef.current.invert([0, 0]);
    const bottomRight = zoomRef.current.invert([rect.width, rect.height]);
    const minCol = Math.floor(Math.min(topLeft[0], bottomRight[0]) / CELL_SIZE);
    const maxCol = Math.ceil(Math.max(topLeft[0], bottomRight[0]) / CELL_SIZE);
    const minRow = Math.floor(Math.min(topLeft[1], bottomRight[1]) / CELL_SIZE);
    const maxRow = Math.ceil(Math.max(topLeft[1], bottomRight[1]) / CELL_SIZE);
    return { minCol, maxCol, minRow, maxRow };
  }, []);

  const handleRandomize = useCallback(() => {
    const bounds = getViewportBounds();
    sendToWorker({ type: 'randomize', payload: { density, bounds } });
    setHistory([]);
  }, [density, getViewportBounds, sendToWorker]);

  const handleClear = useCallback(() => {
    sendToWorker({ type: 'clear' });
    setHistory([]);
  }, [sendToWorker]);

  const handleStep = useCallback(() => {
    sendToWorker({ type: 'step' });
  }, [sendToWorker]);

  const handleToggleRunning = useCallback(() => {
    setRunning((r) => !r);
  }, []);

  return (
    <div className="relative h-screen w-full overflow-hidden bg-linear-to-bl from-slate-950 via-slate-900 to-slate-950 text-slate-100 font-mono">
      <div className="absolute inset-0">
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>

      <HudCard
        generation={generation}
        aliveCount={aliveCount}
        history={history}
        running={running}
        onToggleRunning={handleToggleRunning}
        onStep={handleStep}
        onRandomize={handleRandomize}
        onClear={handleClear}
        speed={speed}
        onSpeedChange={setSpeed}
        density={density}
        onDensityChange={setDensity}
      />
    </div>
  );
}

export default App;
