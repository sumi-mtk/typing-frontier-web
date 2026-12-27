import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as PointEvent,
} from 'react';
import {
  ArrowUpCircle,
  Axe,
  Armchair as Seat,
  BookOpen,
  Camera,
  Coffee,
  Croissant,
  Fish,
  Flower2,
  Hand,
  House,
  Lamp,
  MapPin,
  Minus,
  MousePointer2,
  Move,
  Pickaxe,
  Plus,
  RotateCw,
  Route,
  SquareDashed,
  Store,
  Tent,
  Trash2,
  Trees,
  Undo2,
  Waves,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  catalog,
  facilities,
  facility,
  footprint,
  key,
  plot,
  preview,
  extendRoad,
  same,
  shop,
  type Edit,
  type Network,
} from '../domain/city';
import {
  BUILDING_IDS,
  SHOPS,
  RESOURCE_TYPES,
  type Cell,
  type GameState,
  type Kind,
  type Plot,
  type Resources,
} from '../domain/types';
import { mapKey } from '../domain/input';
import type { World } from '../world/engine';

const tabs = [
  { name: '街路', icon: Route, items: ['select', 'road', 'plaza', 'house'] },
  { name: 'お店', icon: Store, items: SHOPS },
  { name: '施設', icon: Tent, items: BUILDING_IDS },
  { name: '飾り', icon: Flower2, items: ['lamp', 'bench', 'tree', 'flowers', 'fountain'] },
] as const;
type Tool = Kind | 'select';
const icons: Record<Tool, LucideIcon> = {
  select: MousePointer2,
  road: Route,
  house: House,
  plaza: SquareDashed,
  bakery: Croissant,
  fish: Fish,
  florist: Flower2,
  cafe: Coffee,
  camp: Tent,
  lumberYard: Axe,
  quarry: Pickaxe,
  library: BookOpen,
  workshop: Wrench,
  lamp: Lamp,
  bench: Seat,
  tree: Trees,
  flowers: Flower2,
  fountain: Waves,
};
const names = { coin: '金', wood: '木', stone: '石', knowledge: '知' };
function amount(r: Resources) {
  return RESOURCE_TYPES.filter((k) => r[k])
    .map((k) => names[k] + Math.abs(r[k]))
    .join(' ');
}
function description(kind: Kind) {
  if (facility(kind)) return facilities[kind] + 'の効果が上昇。同種は最高レベルのみ';
  if (shop(kind)) return '家と道路でつなぐと、1問ごとに金貨＋1';
  if (kind === 'house') return '店と道路でつなぐと住民＋2';
  if (kind === 'road') return '道路同士は上下左右につながります';
  if (kind === 'flowers' || kind === 'plaza') return '隣の家は住民＋1、店は金貨＋1';
  return '好きな向きに置けます';
}
type Props = {
  game: GameState;
  net: Network;
  world: World;
  apply: (edit: Edit) => boolean;
  undo: () => void;
  canUndo: boolean;
};
type Touch = { x: number; y: number };
const distance = (a: Touch, b: Touch) => Math.hypot(b.x - a.x, b.y - a.y);
const angle = (a: Touch, b: Touch) => Math.atan2(b.y - a.y, b.x - a.x);

export function BuildingPanel({ game, net, world, apply, undo, canUndo }: Props) {
  const [tab, setTab] = useState(0);
  const [tool, setTool] = useState<Tool>('road');
  const [cursor, setCursor] = useState<Cell>({ x: -1, z: 0 });
  const [turn, setTurn] = useState(0);
  const [chosen, choose] = useState<Plot | null>(null);
  const [moving, move] = useState(false);
  const [path, renderPath] = useState<Cell[]>([]);
  const pathRef = useRef<Cell[]>([]);
  function setPath(next: Cell[]) {
    pathRef.current = next;
    renderPath(next);
  }
  const beforePress = useRef<{ cursor: Cell; path: Cell[]; message: string; done: boolean } | null>(
    null,
  );
  const [keyboard, setKeyboard] = useState(false);
  const [message, say] = useState('');
  const [done, setDone] = useState(false);
  const [pan, setPan] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Touch>());
  const gesture = useRef<'place' | 'drag' | 'view' | 'multi' | 'none'>('none');
  const selected = chosen && game.town.plots.includes(chosen) ? chosen : null;
  const target = moving && selected ? selected.kind : tool;
  function command(cell: Cell, via: Cell[]): Edit | null {
    if (selected && moving) return { type: 'move', from: selected, to: cell, rotation: turn };
    if (tool === 'road') return { type: 'road', path: via.length ? via : [cell] };
    if (tool !== 'select') return { type: 'place', plot: plot(tool, cell, turn) };
    return null;
  }
  const edit = command(cursor, path);
  const plan = edit ? preview(game.town, net, game.resources, edit) : null;
  const hovered = net.occupied.get(key(cursor));
  const detail = selected && !moving ? selected : null;
  const kind = target === 'select' ? null : target;
  const name = detail ? catalog[detail.kind].name : kind ? catalog[kind].name : '選択';
  const cost = plan ? amount(plan.cost) : '';
  const upgrade =
    detail && detail.level < catalog[detail.kind].max
      ? preview(game.town, net, game.resources, { type: 'upgrade', from: detail })
      : null;
  const refund = detail
    ? amount(preview(game.town, net, game.resources, { type: 'remove', from: detail }).cost)
    : '';

  const issue = done ? '' : plan?.reason;
  const status = pan
    ? 'ドラッグで移動'
    : detail
      ? net.effects.has(detail)
        ? (detail.kind === 'house' ? '住民 ＋' : '1問ごとの金貨 ＋') +
          net.effects.get(detail) +
          '　広場か花壇で＋1'
        : ((detail.kind === 'house' || shop(detail.kind)) && !net.active.has(detail)
            ? '未接続　'
            : '') + description(detail.kind)
      : issue ||
        (target === 'road'
          ? path.length
            ? '終点で確定　全区間を一括設置'
            : 'ドラッグか Enter で始点を指定'
          : kind
            ? description(kind)
            : '街の建物や道路を選んでください');
  useLayoutEffect(() => {
    const cells = plan ? plan.add.flatMap(footprint) : selected ? footprint(selected) : [cursor];
    world.cursor(
      pan || done
        ? null
        : {
            cells: cells.length ? cells : [cursor],
            models: target === 'road' ? [] : (plan?.add ?? []),
            valid: !issue,
          },
    );
  });
  useEffect(() => {
    const node = surface.current!;
    node.focus({ preventScroll: true });
    function wheel(e: WheelEvent) {
      e.preventDefault();
      world.navigate(0, 0, Math.exp(-e.deltaY * 0.0014));
    }
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [world]);
  function focus() {
    surface.current?.focus({ preventScroll: true });
  }
  function toolChange(t: Tool) {
    setTool(t);
    move(false);
    choose(null);
    setTurn(0);
    setPan(false);
    setPath([]);
    say('');
    setDone(false);
    focus();
  }
  function cancel() {
    setTab(0);
    toolChange('select');
  }
  function rollback() {
    if (canUndo) {
      undo();
      cancel();
      say('元に戻しました');
    }
  }
  function placeAt(cell: Cell, via: Cell[]) {
    const action = command(cell, via);
    if (!action) {
      setDone(false);
      const p = net.occupied.get(key(cell));
      choose(p ?? null);
      say(p ? catalog[p.kind].name + 'を選択' : '空き地です');
      return;
    }
    const check = preview(game.town, net, game.resources, action);
    if (check.reason) {
      setDone(false);
      say(check.reason);
      return;
    }
    if (!apply(action)) return;
    if (moving) cancel();
    setDone(true);
    say(name + (moving ? 'を移動しました' : 'を設置しました'));
    setPath([]);
    focus();
  }
  function change(action: Edit, label: string) {
    const check = preview(game.town, net, game.resources, action);
    if (check.reason) {
      setDone(false);
      say(check.reason);
      return;
    }
    if (apply(action)) {
      cancel();
      say(label);
    }
  }
  function rotate() {
    if (detail)
      change(
        { type: 'move', from: detail, to: detail, rotation: (detail.rotation + 1) % 4 },
        '回転しました',
      );
    else {
      setDone(false);
      setTurn((turn + 1) % 4);
      say('向きを変えました');
      focus();
    }
  }
  function restore() {
    const prior = beforePress.current;
    if (!prior) return;
    setCursor(prior.cursor);
    setPath(prior.path);
    say(prior.message);
    setDone(prior.done);
    beforePress.current = null;
  }
  function trace(e: PointEvent<HTMLDivElement>, cell: Cell) {
    const samples = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const points = samples.map((sample) => world.pick(sample.clientX, sample.clientY));
    points.push(cell);
    const next = extendRoad(pathRef.current, points);
    if (next !== pathRef.current) setPath(next);
    return next;
  }
  function down(e: PointEvent<HTMLDivElement>) {
    focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setKeyboard(false);
    if (fingers.current.size > 1) {
      gesture.current = 'multi';
      restore();
      return;
    }
    beforePress.current = { cursor, path: pathRef.current, message, done };
    if (pan || e.button !== 0 || e.shiftKey) {
      gesture.current = 'view';
      return;
    }
    say('');
    setDone(false);
    const cell = world.pick(e.clientX, e.clientY);
    setCursor(cell);
    gesture.current = tool === 'road' ? 'drag' : 'place';
    if (tool === 'road') setPath([cell]);
  }
  function pointerMove(e: PointEvent<HTMLDivElement>) {
    const touches = fingers.current;
    const prev = touches.get(e.pointerId);
    if (prev) {
      const next = { x: e.clientX, y: e.clientY };
      touches.set(e.pointerId, next);
      const other = [...touches.values()].find((p) => p !== next);
      if (other) {
        const scale = distance(next, other) / Math.max(1, distance(prev, other));
        const delta = angle(next, other) - angle(prev, other);
        world.navigate(
          (next.x - prev.x) / 2,
          (next.y - prev.y) / 2,
          scale,
          Math.atan2(Math.sin(delta), Math.cos(delta)),
        );
        return;
      }
      if (gesture.current === 'multi') return;
      if (gesture.current === 'view') {
        if (e.buttons === 2) world.navigate(0, 0, 1, (next.x - prev.x) * 0.008);
        else world.navigate(next.x - prev.x, next.y - prev.y);
        return;
      }
    }
    if (pan || (!prev && e.pointerType === 'touch')) return;
    const cell = world.pick(e.clientX, e.clientY);
    if (gesture.current === 'drag') trace(e, cell);
    if (!same(cursor, cell)) {
      setKeyboard(false);
      setCursor(cell);
      say('');
      setDone(false);
    }
  }
  function up(e: PointEvent<HTMLDivElement>) {
    const action = gesture.current;
    fingers.current.delete(e.pointerId);
    if (!fingers.current.size) gesture.current = 'none';
    if (action !== 'drag' && action !== 'place') return;
    if (document.elementFromPoint(e.clientX, e.clientY) !== e.currentTarget) {
      restore();
      return;
    }
    beforePress.current = null;
    const cell = world.pick(e.clientX, e.clientY);
    setCursor(cell);
    const via = action === 'drag' ? trace(e, cell) : [];
    if (e.pointerType === 'touch' && (moving || target !== 'select')) {
      setPath(via);
      return;
    }
    placeAt(cell, via);
  }
  function keydown(e: React.KeyboardEvent) {
    const pressed = mapKey(e.nativeEvent);
    if (!pressed) return;
    const delta = (
      { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<
        string,
        [number, number]
      >
    )[pressed];
    if (delta) {
      setKeyboard(true);
      setPan(false);
      const next = {
        x: Math.max(-14, Math.min(13, cursor.x + delta[0])),
        z: Math.max(-11, Math.min(10, cursor.z + delta[1])),
      };
      setCursor(next);
      say('');
      setDone(false);
      world.follow(next);
      if (pathRef.current.length) setPath(extendRoad(pathRef.current, [next]));
    } else if (pressed === 'Enter' && !pan) {
      if (tool === 'road' && !pathRef.current.length) {
        setPath([cursor]);
        say('始点を指定しました');
      } else placeAt(cursor, pathRef.current);
    } else if (pressed === 'Escape') cancel();
    else if (pressed === 'r') rotate();
    else if (pressed === 'z') rollback();
    else if (pressed === 'Delete' && detail)
      change({ type: 'remove', from: detail }, '撤去しました');
    else return;
    e.preventDefault();
  }
  return (
    <>
      <div
        className="surface"
        ref={surface}
        role="group"
        tabIndex={0}
        aria-label="建設用の地図。矢印で移動、Enter で決定、R で回転、Z で取り消し"
        data-pan={pan}
        onKeyDown={keydown}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={down}
        onPointerMove={pointerMove}
        onPointerUp={up}
        onPointerCancel={(e) => {
          fingers.current.delete(e.pointerId);
          gesture.current = 'none';
          restore();
        }}
      />
      <div className="camera">
        <button
          aria-label="地図を移動"
          aria-pressed={pan}
          onClick={() => {
            setPan(!pan);
            focus();
          }}
        >
          <Hand />
        </button>
        <button aria-label="拡大" onClick={() => world.navigate(0, 0, 1.25)}>
          <Plus />
        </button>
        <button aria-label="縮小" onClick={() => world.navigate(0, 0, 0.8)}>
          <Minus />
        </button>
        <button
          title="視点を回転"
          aria-label="視点を回転"
          onClick={() => world.navigate(0, 0, 1, Math.PI / 4)}
        >
          <Camera />
        </button>
        <button aria-label="元に戻す" disabled={!canUndo} onClick={rollback}>
          <Undo2 />
        </button>
      </div>
      <section className="palette paper" aria-label="建設メニュー">
        <div className="tooltabs">
          {tabs.map((entry, i) => (
            <button
              key={entry.name}
              aria-pressed={tab === i}
              onClick={() => {
                setTab(i);
                toolChange(entry.items[0]);
              }}
            >
              <entry.icon size={18} />
              {entry.name}
            </button>
          ))}
        </div>
        <div className="toolrow">
          {detail ? (
            <>
              <button
                onClick={() => {
                  move(true);
                  setTurn(detail.rotation);
                  setCursor(detail);
                  say('');
                  setDone(false);
                  focus();
                }}
              >
                <Move />
                移動
              </button>
              <button onClick={rotate}>
                <RotateCw />
                回転
              </button>
              {upgrade && (
                <button onClick={() => change({ type: 'upgrade', from: detail }, '強化しました')}>
                  <ArrowUpCircle />
                  強化
                </button>
              )}
              <button onClick={() => change({ type: 'remove', from: detail }, '撤去しました')}>
                <Trash2 />
                撤去
              </button>
              <button onClick={cancel}>
                <X />
                戻る
              </button>
            </>
          ) : (
            tabs[tab]!.items.map((t) => {
              const Icon = icons[t];
              return (
                <button key={t} aria-pressed={target === t && !pan} onClick={() => toolChange(t)}>
                  <Icon />
                  {t === 'select' ? '選択' : catalog[t].name}
                </button>
              );
            })
          )}
        </div>
        <div className="plan">
          <span className="sr" role="status" aria-atomic="true">
            {keyboard
              ? `列 ${cursor.x + 15}、行 ${cursor.z + 12}。${issue || message || (hovered && catalog[hovered.kind].name) || name} ${cost}`
              : message}
          </span>
          <div className="details" data-invalid={!!issue}>
            <strong>
              {detail
                ? name + ' Lv.' + detail.level
                : issue
                  ? '× ' + issue
                  : message ||
                    (kind ? '✓ ' + name : hovered ? catalog[hovered.kind].name : '空き地')}{' '}
              <span className="coords">
                {cursor.x + 15}, {cursor.z + 12}
              </span>
            </strong>
            <span>
              {detail
                ? (upgrade ? '強化 ' + amount(upgrade.cost) + '　' : '') +
                  '返金 ' +
                  (refund || 'なし')
                : cost && !moving && !done
                  ? cost + (target === 'road' ? ' / ' + plan!.add.length + 'マス' : '')
                  : ''}
            </span>
            <span>
              {done
                ? '続けて置くにはマスを選んでください'
                : detail && message && message !== name + 'を選択'
                  ? message
                  : issue && target === 'road'
                    ? '全区間を中止'
                    : issue
                      ? '場所や資源を確認してください'
                      : status}
            </span>
          </div>
          {!detail && (
            <div className="tools">
              {moving || path.length > 0 ? (
                <button aria-label="配置を中止" onClick={cancel}>
                  <X />
                </button>
              ) : null}
              {kind && target !== 'road' && (
                <button aria-label="配置の向きを回転" onClick={rotate}>
                  <RotateCw />
                </button>
              )}
              <button
                className="confirm"
                disabled={!!issue || pan || done}
                onClick={() => placeAt(cursor, path)}
              >
                <MapPin size={18} />
                {target === 'select' ? '選択' : '確定'}
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
