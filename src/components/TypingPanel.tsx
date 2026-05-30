import { Keyboard, RotateCcw } from 'lucide-react';
import type { ChangeEvent, RefObject } from 'react';
import type { TypingEvaluation } from '../domain/typing';
import type { TypingPrompt } from '../domain/types';

type TypingPanelProps = {
  prompt: TypingPrompt;
  input: string;
  evaluation: TypingEvaluation;
  inputRef: RefObject<HTMLInputElement | null>;
  isMistake: boolean;
  cpm: number;
  accuracy: number;
  onInputChange: (value: string) => void;
  onResetInput: () => void;
};

export const TypingPanel = ({
  prompt,
  input,
  evaluation,
  inputRef,
  isMistake,
  cpm,
  accuracy,
  onInputChange,
  onResetInput,
}: TypingPanelProps) => {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onInputChange(event.target.value);
  };

  return (
    <section className="typing-panel" aria-labelledby="typing-heading">
      <div className="panel-title-row">
        <div>
          <p className="eyebrow">Typing</p>
          <h2 id="typing-heading">Frontier Board</h2>
        </div>
        <button
          className="icon-button"
          type="button"
          aria-label="入力を消す"
          title="入力を消す"
          onClick={onResetInput}
        >
          <RotateCcw aria-hidden="true" size={18} />
        </button>
      </div>

      <div className="prompt-card">
        <p className="kana-prompt" lang="ja">
          {prompt.text}
        </p>
        <div className="progress-track" aria-label="入力進行">
          <span style={{ width: `${evaluation.progress * 100}%` }} />
        </div>
      </div>

      <label className="typing-label" htmlFor="typing-input">
        Romaji
      </label>
      <div className={isMistake ? 'input-shell input-shell-error' : 'input-shell'}>
        <Keyboard aria-hidden="true" size={18} />
        <input
          ref={inputRef}
          id="typing-input"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={input}
          onChange={handleChange}
          aria-invalid={!evaluation.isPrefix}
          aria-describedby="typing-status"
          placeholder="minato"
        />
      </div>
      <p id="typing-status" className={isMistake ? 'typing-status status-error' : 'typing-status'}>
        {isMistake ? '入力が一致していません' : `次: ${evaluation.nextExpected || 'complete'}`}
      </p>

      <div className="live-metrics" aria-label="現在の入力指標">
        <div>
          <span>CPM</span>
          <strong>{Math.round(cpm)}</strong>
        </div>
        <div>
          <span>Accuracy</span>
          <strong>{Math.round(accuracy * 100)}%</strong>
        </div>
      </div>
    </section>
  );
};
