import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { BuildingPanel } from './components/BuildingPanel';
import { CityMap } from './components/CityMap';
import { ResourcePanel } from './components/ResourcePanel';
import { StatsPanel } from './components/StatsPanel';
import { TypingPanel } from './components/TypingPanel';
import { PROMPTS } from './data/prompts';
import { getShortestCandidateLength, evaluateTypingInput } from './domain/typing';
import { applyTypingReward, createInitialGameState } from './domain/game';
import { clearSavedGame, loadGame, saveGame } from './domain/save';
import { upgradeBuilding } from './domain/city';
import type { BuildingId, GameState, TypingMetrics, TypingPrompt } from './domain/types';

type PromptSession = {
  startedAt: number | null;
  mistakes: number;
  keystrokes: number;
};

const initialSession = (): PromptSession => ({
  startedAt: null,
  mistakes: 0,
  keystrokes: 0,
});

const now = () => performance.now();

export const App = () => {
  const [gameState, setGameState] = useState<GameState>(() => loadGame(window.localStorage));
  const [promptIndex, setPromptIndex] = useState(0);
  const [input, setInput] = useState('');
  const [session, setSession] = useState<PromptSession>(() => initialSession());
  const [lastReward, setLastReward] = useState<string>('Ready');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const prompt = (PROMPTS[promptIndex % PROMPTS.length] ?? PROMPTS[0]) as TypingPrompt;
  const evaluation = useMemo(() => evaluateTypingInput(prompt, input), [input, prompt]);
  const elapsedMs = session.startedAt === null ? 0 : Math.max(0, now() - session.startedAt);
  const shortestLength = getShortestCandidateLength(prompt);
  const liveAccuracy =
    session.keystrokes === 0 ? 1 : Math.max(0, 1 - session.mistakes / session.keystrokes);
  const liveCpm = elapsedMs === 0 ? 0 : (input.length / elapsedMs) * 60_000;

  useEffect(() => {
    saveGame(window.localStorage, gameState);
  }, [gameState]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [promptIndex]);

  const completePrompt = (acceptedInput: string, nextSession: PromptSession) => {
    const completedElapsedMs = Math.max(1, now() - (nextSession.startedAt ?? now()));
    const accuracy = Math.max(0, shortestLength / (shortestLength + nextSession.mistakes));
    const metrics: TypingMetrics = {
      accuracy,
      cpm: (acceptedInput.length / completedElapsedMs) * 60_000,
      combo: gameState.stats.currentCombo + 1,
      elapsedMs: completedElapsedMs,
      mistakes: nextSession.mistakes,
      keystrokes: nextSession.keystrokes,
    };
    const nextState = applyTypingReward(gameState, prompt, metrics);
    const gained = {
      coin: nextState.resources.coin - gameState.resources.coin,
      wood: nextState.resources.wood - gameState.resources.wood,
      stone: nextState.resources.stone - gameState.resources.stone,
      knowledge: nextState.resources.knowledge - gameState.resources.knowledge,
    };

    setGameState(nextState);
    setLastReward(
      `+${gained.coin} coin / +${gained.wood} wood / +${gained.stone} stone / +${gained.knowledge} knowledge`,
    );
    setPromptIndex((current) => current + 1);
    setInput('');
    setSession(initialSession());
  };

  const handleInputChange = (value: string) => {
    const normalized = value.toLowerCase();
    const addedKeystrokes = Math.max(0, normalized.length - input.length);
    const startedAt = session.startedAt ?? now();
    const nextEvaluation = evaluateTypingInput(prompt, normalized);
    const nextSession = {
      startedAt,
      mistakes: session.mistakes + (addedKeystrokes > 0 && !nextEvaluation.isPrefix ? 1 : 0),
      keystrokes: session.keystrokes + addedKeystrokes,
    };

    if (nextEvaluation.isComplete) {
      completePrompt(normalized, nextSession);
      return;
    }

    setSession(nextSession);
    setInput(normalized);
  };

  const handleUpgrade = (buildingId: BuildingId) => {
    setGameState((current) => upgradeBuilding(current, buildingId));
    inputRef.current?.focus();
  };

  const handleReset = () => {
    clearSavedGame(window.localStorage);
    setGameState(createInitialGameState());
    setPromptIndex(0);
    setInput('');
    setSession(initialSession());
    setLastReward('Reset');
    inputRef.current?.focus();
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Original typing x town-building game</p>
          <h1>Typing Frontier</h1>
        </div>
        <button className="secondary-button" type="button" onClick={handleReset}>
          <RotateCcw aria-hidden="true" size={16} />
          <span>Reset</span>
        </button>
      </header>

      <div className="status-strip" role="status" aria-live="polite">
        {lastReward}
      </div>

      <div className="game-layout">
        <div className="primary-column">
          <TypingPanel
            prompt={prompt}
            input={input}
            evaluation={evaluation}
            inputRef={inputRef}
            isMistake={!evaluation.isPrefix}
            cpm={liveCpm}
            accuracy={liveAccuracy}
            onInputChange={handleInputChange}
            onResetInput={() => {
              setInput('');
              setSession(initialSession());
              inputRef.current?.focus();
            }}
          />
          <CityMap buildings={gameState.buildings} />
        </div>

        <aside className="side-column">
          <ResourcePanel resources={gameState.resources} />
          <StatsPanel stats={gameState.stats} />
          <BuildingPanel state={gameState} onUpgrade={handleUpgrade} />
        </aside>
      </div>
    </main>
  );
};
