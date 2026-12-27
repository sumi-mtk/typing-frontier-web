export type Composition = { consumed: string; committed: string | null };
export const emptyComposition: Composition = { consumed: '', committed: null };

// Chrome は insertFromComposition を空の inputType として通知する場合がある。
export function inputPhase(changing: boolean, inputType: string) {
  if (changing) return 'update';
  return inputType === '' || /composition/i.test(inputType) ? 'echo' : 'input';
}
export function readInput(
  state: Composition,
  value: string,
  phase: 'update' | 'commit' | 'input' | 'echo',
  android: boolean,
) {
  const text = value.replace(/ +$/, '');
  const ime = /[^\x00-\x7f]/.test(text);
  const letters = /^[a-z-]+$/i.test(text) ? text : '';
  if (phase === 'update' && !android) return { state, keys: '', ime };
  if (phase === 'echo' && state.committed === text)
    return { state: emptyComposition, keys: '', ime };
  const keys = letters.startsWith(state.consumed) ? letters.slice(state.consumed.length) : '';
  const next: Composition =
    phase === 'update'
      ? { consumed: letters, committed: null }
      : phase === 'commit'
        ? { consumed: '', committed: text }
        : emptyComposition;
  return { state: next, keys, ime };
}

export function mapKey(event: {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  isComposing: boolean;
}) {
  if (event.isComposing || event.altKey) return null;
  const key = event.key;
  if (event.metaKey || event.ctrlKey)
    return !event.shiftKey && key.toLowerCase() === 'z' ? 'z' : null;
  if (key === 'Backspace') return 'Delete';
  return key.length === 1 ? key.toLowerCase() : key;
}
