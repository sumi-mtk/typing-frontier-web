import { expect, it } from 'vitest';
import { readInput, emptyComposition, inputPhase } from '../src/domain/input';
import { initialQuality, adjustQuality } from '../src/domain/quality';
import { load, BACKUP_KEY } from '../src/storage';
it('Androidの英字は変換中の差分だけを使い確定で重ねない', () => {
  let state = emptyComposition;
  const results = [];
  for (const [value, phase] of [
    ['s', 'update'],
    ['s', 'update'],
    ['sh', 'update'],
    ['shi', 'update'],
    ['shi ', 'commit'],
    ['shi ', 'echo'],
    ['i', 'input'],
  ] as const) {
    const result = readInput(state, value, phase, true);
    state = result.state;
    results.push(result.keys);
    expect(result.ime).toBe(false);
  }
  expect(results).toEqual(['s', '', 'h', 'i', '', '', 'i']);
});
it('デスクトップの未確定英字、かな、全角を採点しない', () => {
  expect(readInput(emptyComposition, 'k', 'update', false)).toMatchObject({ keys: '', ime: false });
  expect(readInput(emptyComposition, 'か', 'commit', false)).toMatchObject({ keys: '', ime: true });
  expect(readInput(emptyComposition, 'ａ', 'update', true)).toMatchObject({ keys: '', ime: true });
  expect(readInput(emptyComposition, 'ka ', 'commit', false).keys).toBe('ka');
});
it('30 Hz 固定で品質を下げず、長いフレームや不規則な遅延では下げる', () => {
  expect(adjustQuality(initialQuality, 33.3, 33, 34).level).toBe(2);
  expect(adjustQuality(initialQuality, 300, 290, 310).level).toBe(1);
  let q = adjustQuality(initialQuality, 33, 16, 51);
  for (let i = 0; i < 11; i++) q = adjustQuality(q, 16.6, 16, 17);
  expect(q.level).toBe(1);
  expect(adjustQuality(q, 16.6, 16, 17).level).toBe(2);
});
it.each(['{oops', '{"version":9}', ''])(
  '読めない原文を同じキーに1件退避し失敗時には上書きを止める %s',
  (raw) => {
    const saved = new Map<string, string>();
    const ok = load(() => ({ getItem: () => raw, setItem: (k, v) => saved.set(k, v) }));
    expect([...saved]).toEqual([[BACKUP_KEY, raw]]);
    expect(ok.message).toContain('退避して');
    const failed = load(() => ({
      getItem: () => raw,
      setItem: () => {
        throw Error('quota');
      },
    }));
    expect(failed.writable).toBe(false);
    expect(failed.message).toContain('退避できません');
  },
);
it('長いフレームが繰り返される場合に一度きりの停止と区別する', () => {
  const first = adjustQuality(initialQuality, 36, 16, 520);
  expect(first.level).toBe(2);
  expect(adjustQuality(first, 36, 16, 520).level).toBe(1);
});

it('種類が空の確定通知は重複させず、次の同じ英字は受け付ける', () => {
  const a = readInput(emptyComposition, 'a', inputPhase(true, 'insertCompositionText'), true);
  const final = readInput(a.state, 'a ', 'commit', true);
  const echo = readInput(final.state, 'a ', inputPhase(false, ''), true);
  const repeated = readInput(echo.state, 'a', inputPhase(false, 'insertText'), true);
  expect([a.keys, final.keys, echo.keys, repeated.keys]).toEqual(['a', '', '', 'a']);
  expect(readInput(final.state, 'a', inputPhase(false, 'insertText'), true).keys).toBe('a');
});
