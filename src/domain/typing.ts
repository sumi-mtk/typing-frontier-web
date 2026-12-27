import type { PromptToken, TypingPrompt } from './types';

export const ROMAJI_TABLE: Record<string, readonly string[]> = {
  あ: ['a'],
  い: ['i'],
  う: ['u'],
  え: ['e'],
  お: ['o'],
  か: ['ka'],
  き: ['ki'],
  く: ['ku'],
  け: ['ke'],
  こ: ['ko'],
  さ: ['sa'],
  し: ['shi', 'si'],
  す: ['su'],
  せ: ['se'],
  そ: ['so'],
  た: ['ta'],
  ち: ['chi', 'ti'],
  つ: ['tsu', 'tu'],
  て: ['te'],
  と: ['to'],
  な: ['na'],
  に: ['ni'],
  ぬ: ['nu'],
  ね: ['ne'],
  の: ['no'],
  は: ['ha'],
  ひ: ['hi'],
  ふ: ['fu', 'hu'],
  へ: ['he'],
  ほ: ['ho'],
  ま: ['ma'],
  み: ['mi'],
  む: ['mu'],
  め: ['me'],
  も: ['mo'],
  や: ['ya'],
  ゆ: ['yu'],
  よ: ['yo'],
  ら: ['ra'],
  り: ['ri'],
  る: ['ru'],
  れ: ['re'],
  ろ: ['ro'],
  わ: ['wa'],
  を: ['wo', 'o'],
  ん: ['nn'],
  ー: ['-'],
  っ: ['ltu', 'xtu', 'ltsu', 'xtsu'],
  が: ['ga'],
  ぎ: ['gi'],
  ぐ: ['gu'],
  げ: ['ge'],
  ご: ['go'],
  ざ: ['za'],
  じ: ['ji', 'zi'],
  ず: ['zu'],
  ぜ: ['ze'],
  ぞ: ['zo'],
  だ: ['da'],
  ぢ: ['ji', 'di'],
  づ: ['zu', 'du'],
  で: ['de'],
  ど: ['do'],
  ば: ['ba'],
  び: ['bi'],
  ぶ: ['bu'],
  べ: ['be'],
  ぼ: ['bo'],
  ぱ: ['pa'],
  ぴ: ['pi'],
  ぷ: ['pu'],
  ぺ: ['pe'],
  ぽ: ['po'],
};

const blends = {
  き: ['ky'],
  ぎ: ['gy'],
  し: ['sh', 'sy'],
  じ: ['j', 'zy', 'jy'],
  ち: ['ch', 'ty', 'cy'],
  に: ['ny'],
  ひ: ['hy'],
  び: ['by'],
  ぴ: ['py'],
  み: ['my'],
  り: ['ry'],
};
for (const [prefix, stems] of Object.entries(blends)) {
  for (const [small, vowel] of Object.entries({ ゃ: 'a', ゅ: 'u', ょ: 'o' })) {
    ROMAJI_TABLE[prefix + small] = stems.map((stem) => stem + vowel);
  }
}

export function tokenForKana(kana: string): PromptToken {
  const romaji = ROMAJI_TABLE[kana];
  if (!romaji) throw new Error(`Unsupported kana token: ${kana}`);
  return { kana, romaji };
}
export function createPromptTokens(text: string) {
  const tokens: PromptToken[] = [];
  for (let i = 0; i < text.length; ) {
    const pair = text.slice(i, i + 2);
    const token = tokenForKana(ROMAJI_TABLE[pair] ? pair : text[i]!);
    tokens.push(token);
    i += token.kana.length;
  }
  return tokens.map((token, i) => {
    const next = tokens[i + 1];
    if (next && token.kana === 'ん' && next.romaji.every((s) => !/^[aiueoyn]/.test(s)))
      return { kana: 'ん', romaji: ['n', 'nn'] };
    if (next && token.kana === 'っ') {
      const initials = next.romaji.map((s) => s[0]!).filter((s) => !/[aiueon]/.test(s));
      return { kana: 'っ', romaji: [...new Set(initials), ...token.romaji] };
    }
    return token;
  });
}

export type Cursor = {
  index: number;
  prefix: string;
  input: string;
  repeat: string;
  extraN: boolean;
};
export const start: Cursor = { index: 0, prefix: '', input: '', repeat: '', extraN: false };
function options(token: PromptToken, cursor: Cursor) {
  return token.romaji.filter((s) => s.startsWith(cursor.repeat) && s.startsWith(cursor.prefix));
}
export function advance(
  tokens: readonly PromptToken[],
  cursor: Cursor,
  key: string,
): Cursor | null {
  const token = tokens[cursor.index];
  if (!token || !/^[a-z-]$/i.test(key)) return null;
  const letter = key.toLowerCase();
  const input = cursor.input + letter;
  if (cursor.extraN && letter === 'n') return { ...cursor, input, extraN: false };
  const prefix = cursor.prefix + letter;
  const partial = { ...cursor, input, prefix, extraN: false };
  const choices = options(token, partial);
  if (!choices.length) return null;
  if (!choices.includes(prefix)) return partial;
  return {
    index: cursor.index + 1,
    prefix: '',
    input,
    repeat: token.kana === 'っ' && prefix.length === 1 ? prefix : '',
    extraN: token.kana === 'ん' && prefix === 'n',
  };
}
export function remaining(tokens: readonly PromptToken[], cursor: Cursor) {
  const token = tokens[cursor.index];
  if (!token) return '';
  return (
    options(token, cursor)[0]!.slice(cursor.prefix.length) +
    tokens
      .slice(cursor.index + 1)
      .map((t) => t.romaji[0])
      .join('')
  );
}
export function evaluateTypingInput(prompt: TypingPrompt, input: string) {
  let cursor = start;
  for (const key of input) {
    const next = advance(prompt.tokens, cursor, key);
    if (!next) return { isComplete: false, isPrefix: false };
    cursor = next;
  }
  return { isComplete: cursor.index === prompt.tokens.length, isPrefix: true };
}
export const acceptsRomaji = (prompt: TypingPrompt, input: string) =>
  evaluateTypingInput(prompt, input).isComplete;
