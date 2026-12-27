import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChartNoAxesColumn, Keyboard, Hammer, X, ShipWheel, Volume2, VolumeX } from 'lucide-react';
import { BuildingPanel } from './components/BuildingPanel';
import { ResourcePanel } from './components/ResourcePanel';
import { StatsPanel } from './components/StatsPanel';
import { TypingPanel } from './components/TypingPanel';
import { question } from './data/prompts';
import { applyTypingReward, createInitialGameState } from './domain/game';
import { SAVE_KEY } from './domain/save';
import { subtractResources } from './domain/resources';
import {
  analyze,
  applyEdit,
  catalog,
  center,
  remember,
  shop,
  stages,
  thresholds,
  undo,
  type Edit,
  type Change,
} from './domain/city';
import { type Resources, type TypingMetrics } from './domain/types';
import type { World } from './world/engine';
import { createAudio, type Cue } from './audio';

import type { load } from './storage';
export function App({ initial }: { initial: ReturnType<typeof load> }) {
  const [game, setGame] = useState(initial.state);
  const [notice, setNotice] = useState(initial.message);
  const [error, setError] = useState('');
  const [audioError, setAudioError] = useState('');
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<readonly Change[]>([]);
  const net = useMemo(() => analyze(game.town.plots), [game.town.plots]);
  const targets = useMemo(
    () => game.town.plots.filter((p) => catalog[p.kind].max > 1).map(center),
    [game.town.plots],
  );
  const hitIndex = useRef(0);

  const [gain, setGain] = useState<Resources | null>(null);
  const [epoch, resetBoard] = useState(0);
  const [audio] = useState(createAudio);
  const [world, setWorld] = useState<World | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const stats = useRef<HTMLOutputElement>(null);
  const record = useRef<HTMLDialogElement>(null),
    confirm = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const prompt = question(game.stats.completedPrompts);
  const guide = game.guided && !net.stores.length;
  const goal = guide
    ? !game.stats.completedPrompts && !editing
      ? '1問打って建設費を稼ごう'
      : !game.town.plots.some((p) => p.kind === 'house')
        ? '家を置こう'
        : net.roads.size <= 2
          ? '家の前の道を延ばそう'
          : !game.town.plots.some((p) => shop(p.kind))
            ? 'お店を選んで道沿いに置こう'
            : '家と店を道路でつなごう'
    : net.stage === 4
      ? '星の都　店の収入 ＋' + net.bonus
      : '次は' +
        stages[net.stage + 1] +
        '　発展度 ' +
        net.points +
        ' / ' +
        thresholds[net.stage + 1];

  const showStats = new URLSearchParams(location.search).has('stats');
  useLayoutEffect(() => {
    if (game.muted) return;
    let active = true;
    queueMicrotask(() => {
      if (active) void audio.prepare().catch(() => setAudioError('効果音を準備できません。'));
    });
    return () => {
      active = false;
      void audio.close().catch(() => setAudioError('音声を停止できません。'));
    };
  }, [audio, game.muted]);
  useEffect(() => {
    let active = true;
    let engine: World | undefined;
    const host = container.current!;
    function failed(message: string) {
      if (!active) return;
      setWorld(null);
      setEditing(false);
      setError(message);
    }
    void import('./world/engine')
      .then(({ mount }) => {
        if (!active) return;
        engine = mount(host, stats.current, failed, () => {
          if (active && engine?.available()) setWorld(engine);
        });
        engine.sync(initial.state, analyze(initial.state.town.plots), false);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        console.error(reason);
        engine?.dispose();
        failed('3D 表示を読み込めません。入力は続けられます。');
      });
    return () => {
      active = false;
      engine?.dispose();
    };
  }, [initial]);
  useEffect(() => {
    world?.sync(game, net, editing);
  }, [world, game, net, editing]);
  useEffect(() => {
    if (!initial.writable) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(game));
    } catch {
      queueMicrotask(() =>
        setNotice('保存できません。ブラウザの空き容量と設定を確認してください。'),
      );
    }
  }, [game, initial]);
  useEffect(() => {
    if (!gain) return;
    const timer = setTimeout(() => setGain(null), 1800);
    return () => clearTimeout(timer);
  }, [gain]);
  useEffect(() => {
    const view = window.visualViewport;
    function resize() {
      document.documentElement.style.setProperty(
        '--view',
        (view ? view.height * view.scale : window.innerHeight) + 'px',
      );
    }
    function switchMode(e: KeyboardEvent) {
      if (
        e.key !== '/' ||
        !world?.available() ||
        e.repeat ||
        e.isComposing ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector('dialog[open]')
      )
        return;
      e.preventDefault();
      setEditing((v) => !v);
      toggle.current?.focus({ preventScroll: true });
    }
    resize();
    view?.addEventListener('resize', resize);
    window.addEventListener('keydown', switchMode);
    return () => {
      view?.removeEventListener('resize', resize);
      window.removeEventListener('keydown', switchMode);
    };
  }, [world]);
  function play(cue: Cue) {
    if (!game.muted && !audioError)
      void audio.play(cue).catch(() => setAudioError('効果音を再生できません。'));
  }
  function hit(ok: boolean) {
    if (ok)
      world?.hit(targets.length ? targets[hitIndex.current++ % targets.length]! : { x: 0, z: 0 });
    play(ok ? 'key' : 'miss');
  }
  function complete(metrics: TypingMetrics) {
    const updated = applyTypingReward(game, prompt, metrics, net);
    const rewards = subtractResources(updated.resources, game.resources);
    setGame(updated);
    setGain(rewards);
    for (const p of net.stores.slice(0, 5)) world?.hit(center(p));
    world?.celebrate();
    play('reward');
  }
  function reset() {
    setGame({ ...createInitialGameState(), muted: game.muted });
    resetBoard((v) => v + 1);
    setEditing(false);
    setHistory([]);
    setGain(null);
    confirm.current?.close();
    record.current?.close();
  }
  function build(edit: Edit) {
    if (!editing || !world?.available()) return false;
    const next = applyEdit(game, edit);
    if (next === game) return false;
    setHistory(remember(history, game, next));
    setGame(next);
    play('build');
    return true;
  }
  function rollback() {
    if (!editing || !world?.available()) return;
    const change = history.at(-1);
    if (!change) return;
    setGame(undo(game, change));
    setHistory(history.slice(0, -1));
    play('build');
  }
  return (
    <main data-editing={editing}>
      <div className="world" ref={container} aria-hidden="true" />
      <header>
        <div className="island">
          <ShipWheel size={43} strokeWidth={2.4} aria-hidden />
          <div>
            <h1>潮風の島</h1>
            <span>
              {stages[net.stage]}　{net.residents}人　{net.stores.length}店
            </span>
          </div>
        </div>
        <ResourcePanel resources={game.resources} />
        <div className="controls">
          <button
            aria-label={game.muted ? '音を出す' : '消音にする'}
            onClick={() => {
              setAudioError('');
              setGame({ ...game, muted: !game.muted });
            }}
          >
            {game.muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button aria-label="開拓の記録" onClick={() => record.current?.showModal()}>
            <ChartNoAxesColumn />
          </button>
        </div>
      </header>
      <div className="actions">
        <button
          className="goal"
          aria-label={editing ? '打つ' : '建てる'}
          ref={toggle}
          aria-keyshortcuts="/"
          disabled={!world}
          onClick={() => {
            if (world?.available()) setEditing(!editing);
          }}
        >
          {editing ? <Keyboard size={22} /> : <Hammer size={22} />}
          {editing ? '打つ' : '建てる'}
          <kbd>/</kbd>
        </button>
        <div className="objective">
          <span>{goal}</span>
          {guide && (
            <button aria-label="案内を終了" onClick={() => setGame({ ...game, guided: false })}>
              <X size={16} />
            </button>
          )}
        </div>
      </div>
      {editing && world && (
        <BuildingPanel
          game={game}
          net={net}
          apply={build}
          world={world}
          undo={rollback}
          canUndo={!!history.length}
        />
      )}
      {showStats && <output ref={stats} className="debug" />}
      <div className="alerts" role="status">
        {[error, notice, audioError].filter(Boolean).map((message) => (
          <p key={message}>{message}</p>
        ))}
      </div>
      <div className="dock" hidden={editing}>
        {gain && (
          <div role="status" className="gain">
            <ResourcePanel resources={gain} gain />
          </div>
        )}
        <TypingPanel
          key={epoch}
          prompt={prompt}
          number={game.stats.completedPrompts + 1}
          combo={game.stats.currentCombo}
          paused={editing}
          hit={hit}
          complete={complete}
        />
      </div>
      <StatsPanel stats={game.stats} dialog={record} reset={() => confirm.current?.showModal()} />
      <dialog
        className="paper"
        role="alertdialog"
        aria-labelledby="reset-title"
        aria-describedby="reset-description"
        ref={confirm}
      >
        <h2 id="reset-title">島をリセットしますか？</h2>
        <p id="reset-description">建物、資源、記録をすべて消します。この操作は取り消せません。</p>
        <div className="row">
          <button onClick={() => confirm.current?.close()}>キャンセル</button>
          <button className="danger" onClick={reset}>
            リセットする
          </button>
        </div>
      </dialog>
    </main>
  );
}
