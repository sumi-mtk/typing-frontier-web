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
  ん: ['n'],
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

const cartesianAppend = (prefixes: readonly string[], suffixes: readonly string[]): string[] =>
  prefixes.flatMap((prefix) => suffixes.map((suffix) => `${prefix}${suffix}`));

export const tokenForKana = (kana: string): PromptToken => {
  const romaji = ROMAJI_TABLE[kana];

  if (!romaji) {
    throw new Error(`Unsupported kana token: ${kana}`);
  }

  return { kana, romaji };
};

export const createPromptTokens = (text: string): PromptToken[] =>
  [...text].map((kana) => tokenForKana(kana));

export const buildRomajiCandidates = (prompt: TypingPrompt): string[] =>
  prompt.tokens.reduce<string[]>(
    (candidates, token) => cartesianAppend(candidates, token.romaji),
    [''],
  );

export const getShortestCandidateLength = (prompt: TypingPrompt): number =>
  Math.min(...buildRomajiCandidates(prompt).map((candidate) => candidate.length));

export type TypingEvaluation = {
  input: string;
  isComplete: boolean;
  isPrefix: boolean;
  acceptedCandidate: string | null;
  nextExpected: string;
  progress: number;
};

export const evaluateTypingInput = (prompt: TypingPrompt, rawInput: string): TypingEvaluation => {
  const input = rawInput.trim().toLowerCase();
  const candidates = buildRomajiCandidates(prompt);
  const acceptedCandidate = candidates.find((candidate) => candidate === input) ?? null;
  const prefixCandidate = candidates.find((candidate) => candidate.startsWith(input));
  const guideCandidate = prefixCandidate ?? candidates[0] ?? '';

  return {
    input,
    isComplete: acceptedCandidate !== null,
    isPrefix: input.length === 0 || prefixCandidate !== undefined || acceptedCandidate !== null,
    acceptedCandidate,
    nextExpected: guideCandidate.slice(input.length, input.length + 1),
    progress: guideCandidate.length === 0 ? 1 : Math.min(1, input.length / guideCandidate.length),
  };
};

export const acceptsRomaji = (prompt: TypingPrompt, input: string): boolean =>
  evaluateTypingInput(prompt, input).isComplete;
