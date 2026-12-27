import { CELL, type Network } from '../domain/city';
import type { Cell, GameState, Town } from '../domain/types';
import type { CursorView } from './town';

export type Viewport = {
  width: number;
  height: number;
  dpr: number;
  hidden: boolean;
  reduced: boolean;
};
export type Command =
  | {
      type: 'start';
      canvas: OffscreenCanvas;
      view: Viewport;
      query: string;
      town: Town;
      net: Network;
      combo: number;
    }
  | { type: 'sync'; layout: { town: Town; net: Network } | null; combo: number; editing: boolean }
  | { type: 'view'; view: Viewport }
  | { type: 'navigate'; dx: number; dy: number; factor: number; turn: number }
  | { type: 'follow' | 'hit'; cell: Cell }
  | { type: 'cursor'; value: CursorView | null }
  | { type: 'celebrate' | 'stop' };
export type FrameMessage =
  | { type: 'ready' | 'failed' | 'stopped' }
  | { type: 'stats'; text: string }
  | { type: 'projection'; matrix: number[] };

export type World = ReturnType<typeof mount>;
export function mount(
  host: HTMLDivElement,
  stats: HTMLOutputElement | null,
  failed: (message: string) => void,
  onReady: () => void,
) {
  const canvas = document.createElement('canvas');
  const offscreen = canvas.transferControlToOffscreen();
  const worker = new Worker(new URL('./render.ts', import.meta.url), { type: 'module' });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false,
    stopped = false,
    built: Town | undefined;
  let matrix: number[] = [];
  function viewport(): Viewport {
    return {
      width: host.clientWidth,
      height: host.clientHeight,
      dpr: devicePixelRatio,
      reduced: motion.matches,
      hidden: document.hidden,
    };
  }
  function send(command: Command) {
    if (!stopped) worker.postMessage(command, command.type === 'start' ? [command.canvas] : []);
  }
  function resize() {
    send({ type: 'view', view: viewport() });
  }
  const observer = new ResizeObserver(resize);
  // 画面間の移動では大きさが同じまま DPR だけが変わり、ResizeObserver は反応しない。
  let density: MediaQueryList | undefined;
  function watchDensity() {
    density?.removeEventListener('change', densityChanged);
    density = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    density.addEventListener('change', densityChanged);
  }
  function densityChanged() {
    watchDensity();
    resize();
  }
  function dispose() {
    if (stopped) return;
    send({ type: 'stop' });
    stopped = true;
    canvas.remove();
    observer.disconnect();
    density?.removeEventListener('change', densityChanged);
    motion.removeEventListener('change', resize);
    document.removeEventListener('visibilitychange', resize);
  }
  function fail() {
    if (stopped) return;
    dispose();
    failed('3D 表示を開始または継続できません。入力は続けられます。');
  }
  worker.onerror = worker.onmessageerror = () => {
    fail();
    worker.terminate();
  };
  worker.onmessage = ({ data }: MessageEvent<FrameMessage>) => {
    if (data.type === 'stopped') {
      worker.terminate();
      return;
    }
    if (stopped) return;
    switch (data.type) {
      case 'ready':
        host.append(canvas);
        visible = true;
        onReady();
        break;
      case 'projection':
        matrix = data.matrix;
        break;
      case 'stats':
        if (stats) stats.value = data.text;
        break;
      case 'failed':
        fail();
        break;
    }
  };
  function sync(game: GameState, net: Network, editing: boolean) {
    const {
      town,
      stats: { currentCombo: combo },
    } = game;
    if (!built) {
      send({
        type: 'start',
        canvas: offscreen,
        view: viewport(),
        query: location.search,
        town,
        net,
        combo,
      });
      observer.observe(host);
      watchDensity();
      motion.addEventListener('change', resize);
      document.addEventListener('visibilitychange', resize);
    } else send({ type: 'sync', layout: built === town ? null : { town, net }, combo, editing });
    built = town;
  }
  function pick(clientX: number, clientY: number): Cell {
    const rect = host.getBoundingClientRect();
    const x = ((clientX - rect.left) * 2) / rect.width - 1,
      y = 1 - ((clientY - rect.top) * 2) / rect.height;
    const w = matrix[2]! * x + matrix[5]! * y + matrix[8]!;
    if (!(w > 0)) return { x: 14, z: 11 };
    return {
      x: Math.floor((matrix[0]! * x + matrix[3]! * y + matrix[6]!) / w / CELL),
      z: Math.floor((matrix[1]! * x + matrix[4]! * y + matrix[7]!) / w / CELL),
    };
  }
  return {
    sync,
    dispose,
    pick,
    available: () => visible && !stopped,
    navigate(dx: number, dy: number, factor = 1, turn = 0) {
      send({ type: 'navigate', dx, dy, factor, turn });
    },
    follow(cell: Cell) {
      send({ type: 'follow', cell });
    },
    hit(cell: Cell) {
      send({ type: 'hit', cell });
    },
    celebrate() {
      send({ type: 'celebrate' });
    },
    cursor(value: CursorView | null) {
      send({ type: 'cursor', value });
    },
  };
}
