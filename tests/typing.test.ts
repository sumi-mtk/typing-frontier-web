import { describe, expect, it } from 'vitest';
import { acceptsRomaji, evaluateTypingInput, tokenForKana } from '../src/domain/typing';
import type { TypingPrompt } from '../src/domain/types';

const singleKanaPrompt = (kana: string): TypingPrompt => ({
  id: kana,
  text: kana,
  tokens: [tokenForKana(kana)],
});

describe('romaji typing', () => {
  it('accepts shi and si for し', () => {
    const prompt = singleKanaPrompt('し');

    expect(acceptsRomaji(prompt, 'shi')).toBe(true);
    expect(acceptsRomaji(prompt, 'si')).toBe(true);
  });

  it('accepts chi and ti for ち', () => {
    const prompt = singleKanaPrompt('ち');

    expect(acceptsRomaji(prompt, 'chi')).toBe(true);
    expect(acceptsRomaji(prompt, 'ti')).toBe(true);
  });

  it('detects incorrect input', () => {
    const prompt = singleKanaPrompt('し');

    expect(evaluateTypingInput(prompt, 'sa')).toMatchObject({
      isComplete: false,
      isPrefix: false,
    });
  });
});
