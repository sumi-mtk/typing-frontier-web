import { createPromptTokens } from '../domain/typing';
import type { TypingPrompt } from '../domain/types';

const prompt = (
  id: string,
  text: string,
  rewardBias: TypingPrompt['rewardBias'] = {},
): TypingPrompt => ({
  id,
  text,
  tokens: createPromptTokens(text),
  rewardBias,
});

export const PROMPTS: readonly TypingPrompt[] = [
  prompt('harbor', 'みなと', { coin: 1.12 }),
  prompt('windmark', 'かぜのしるし', { knowledge: 1.18 }),
  prompt('smallhouse', 'ちいさないえ', { wood: 1.12 }),
  prompt('route', 'ふねのこうろ', { stone: 1.1 }),
  prompt('soil', 'つちといし', { wood: 1.08, stone: 1.18 }),
  prompt('mapdesk', 'ちずとほん', { knowledge: 1.2 }),
  prompt('quietbay', 'しずかなうみ', { coin: 1.08, knowledge: 1.08 }),
  prompt('worklight', 'こうぼうのひ', { stone: 1.08, knowledge: 1.08 }),
  prompt('ownstep', 'じぶんのあし', { coin: 1.08, wood: 1.08 }),
];
