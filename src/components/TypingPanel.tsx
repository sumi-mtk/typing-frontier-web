import { useLayoutEffect, useRef } from 'react';
import { Flame, Keyboard, Star, Target } from 'lucide-react';
import { emptyComposition, readInput, inputPhase } from '../domain/input';
import { advance, remaining, start } from '../domain/typing';
import type { question } from '../data/prompts';
import type { TypingMetrics } from '../domain/types';

type Props = {
  prompt: ReturnType<typeof question>;
  number: number;
  combo: number;
  paused: boolean;
  hit: (ok: boolean) => void;
  complete: (metrics: TypingMetrics) => void;
};
export function TypingPanel({ prompt, number, combo, hit, complete, paused }: Props) {
  const field = useRef<HTMLInputElement>(null);
  const board = useRef<HTMLElement>(null);
  const session = useRef({ cursor: start, started: 0, misses: 0, batch: false });
  const composing = useRef(false);
  const buffer = useRef(emptyComposition);
  useLayoutEffect(() => {
    if (paused) {
      const since = performance.now();
      return () => {
        if (session.current.started) session.current.started += performance.now() - since;
      };
    }
    const input = field.current!,
      panel = board.current!;
    const find = (name: string) => panel.querySelector<HTMLElement>('.' + name)!;
    const kana = find('kana'),
      roman = find('roman'),
      accuracy = find('accuracy'),
      hint = find('hint'),
      progress = find('progress');
    const { tokens } = prompt;
    let flash = 0;
    const normal = '半角英字で入力';
    function showIme(value: boolean) {
      if ((hint.dataset.error === 'true') === value) return;
      hint.textContent = value ? 'IME をオフにしてください' : normal;
      hint.dataset.error = String(value);
    }
    function paint() {
      const { cursor, misses } = session.current;
      const tail = remaining(tokens, cursor);
      const done = tokens
        .slice(0, cursor.index)
        .map((t) => t.kana)
        .join('');
      const next = tokens[cursor.index]?.kana ?? '';
      function line(el: HTMLElement, before: string, active: string, after: string) {
        el.children[0]!.textContent = before;
        el.children[1]!.textContent = active;
        el.children[2]!.textContent = after;
      }
      line(kana, done, next, prompt.kana.slice(done.length + next.length));
      line(roman, cursor.input, tail.slice(0, 1), tail.slice(1));
      accuracy.textContent =
        Math.round(100 * (1 - misses / Math.max(1, misses + cursor.input.length))) + '%';
      progress.style.transform =
        'scaleX(' + cursor.input.length / (cursor.input.length + tail.length) + ')';
    }
    paint();
    function accept(value: string) {
      if (hint.dataset.error === 'true') showIme(false);
      const s = session.current;
      const batch = value.length > 1;
      if (batch) s.batch = true;
      for (const key of value) {
        const next = advance(tokens, s.cursor, key);
        s.started ||= performance.now();
        clearTimeout(flash);
        panel.removeAttribute('data-miss');
        if (!next) {
          s.misses++;
          panel.dataset.miss = 'true';
          flash = window.setTimeout(() => panel.removeAttribute('data-miss'), 165);
          if (!batch) hit(false);
          continue;
        }
        s.cursor = next;
        if (!batch) hit(true);
        if (next.index === tokens.length) {
          const elapsedMs = Math.max(1, performance.now() - s.started);
          const keystrokes = next.input.length + s.misses;
          complete({
            elapsedMs,
            keystrokes,
            mistakes: s.misses,
            accuracy: next.input.length / keystrokes,
            cpm: s.batch ? 0 : (next.input.length * 60000) / elapsedMs,
            combo: s.misses ? 0 : combo + 1,
          });
          session.current = { cursor: start, started: 0, misses: 0, batch: false };
          return;
        }
      }
      paint();
    }
    const android = /Android/i.test(navigator.userAgent);
    function process(value: string, phase: Parameters<typeof readInput>[2]) {
      const result = readInput(buffer.current, value, phase, android);
      buffer.current = result.state;
      showIme(result.ime);
      if (result.keys) accept(result.keys);
    }
    function onInput(event: Event) {
      const changing = composing.current || (event instanceof InputEvent && event.isComposing);
      process(
        input.value,
        inputPhase(changing, event instanceof InputEvent ? event.inputType : ''),
      );
      if (!changing) input.value = '';
    }
    function compose() {
      composing.current = true;
      buffer.current = emptyComposition;
    }
    function update(event: CompositionEvent) {
      process(event.data, 'update');
    }
    function commit(event: CompositionEvent) {
      composing.current = false;
      process(event.data, 'commit');
      input.value = '';
    }
    function shortcut(e: KeyboardEvent) {
      if (
        e.target !== input &&
        !document.querySelector('dialog[open]') &&
        (e.isComposing || e.key === 'Process')
      ) {
        input.focus({ preventScroll: true });
        return;
      }
      if (
        e.target === input ||
        e.isComposing ||
        e.keyCode === 229 ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector('dialog[open]') ||
        !/^[a-z-]$/i.test(e.key)
      )
        return;

      input.focus({ preventScroll: true });
      e.preventDefault();
      accept(e.key);
    }
    function blur() {
      composing.current = false;
      buffer.current = emptyComposition;
      input.value = '';
      showIme(false);
    }
    input.addEventListener('input', onInput);
    input.addEventListener('compositionstart', compose);
    input.addEventListener('compositionupdate', update);
    input.addEventListener('compositionend', commit);
    input.addEventListener('blur', blur);
    window.addEventListener('keydown', shortcut);
    return () => {
      clearTimeout(flash);
      panel.removeAttribute('data-miss');
      input.removeEventListener('input', onInput);
      input.removeEventListener('compositionstart', compose);
      input.removeEventListener('compositionupdate', update);
      input.removeEventListener('compositionend', commit);
      input.removeEventListener('blur', blur);
      window.removeEventListener('keydown', shortcut);
    };
  }, [prompt, hit, complete, combo, paused]);
  return (
    <section className="paper board" ref={board} aria-label="タイピング">
      <div className="ribbon">
        <Star size={17} fill="currentColor" />第 {number} 問<span>{prompt.difficulty}</span>
      </div>
      <h2 id="sentence" aria-live="polite">
        {prompt.text}
      </h2>
      <div className="kana">
        <span />
        <b />
        <span />
      </div>
      <div className="roman" id="guide">
        <span />
        <b />
        <span />
      </div>
      <input
        ref={field}
        disabled={paused}
        aria-label="ローマ字を入力"
        aria-describedby="sentence guide help"
        lang="en"
        inputMode="text"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
      />
      <div className="track">
        <div className="progress" />
      </div>
      <div className="row footer">
        <span>
          <Target size={18} />
          <span className="wide">正確率</span>
          <strong className="accuracy">100%</strong>
        </span>
        <span id="help">
          <Keyboard size={18} />
          <span className="tap">タップして入力</span>
          <span className="hint" role="status">
            半角英字で入力
          </span>
        </span>
        <span>
          <Flame className="flame" size={21} />
          <strong>{combo}</strong>
          <span className="wide">コンボ</span>
        </span>
      </div>
    </section>
  );
}
