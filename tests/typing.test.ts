import { describe, expect, it } from 'vitest';
import { PROMPTS, question } from '../src/data/prompts';
import {
  advance,
  createPromptTokens,
  remaining,
  start,
  acceptsRomaji,
  evaluateTypingInput,
  tokenForKana,
} from '../src/domain/typing';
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

describe('逐次入力', () => {
  it.each([
    ['しゃ', 'sha'],
    ['しゃ', 'sya'],
    ['きゅう', 'kyuu'],
    ['っか', 'kka'],
    ['っか', 'ltuka'],
    ['っか', 'xtsuka'],
    ['っち', 'cchi'],
    ['っち', 'tti'],
    ['ぼーと', 'bo-to'],
    ['かんじ', 'kanji'],
    ['かんじ', 'kannzi'],
    ['ほん', 'honn'],
    ['んや', 'nnya'],
    ['んな', 'nnna'],
    ['んあ', 'nna'],
  ])('%s を %s で打てる', (text, input) => {
    expect(acceptsRomaji({ id: text, text, tokens: createPromptTokens(text) }, input)).toBe(true);
  });
  it.each([
    ['ほん', 'hon'],
    ['んあ', 'na'],
    ['んや', 'nya'],
    ['んな', 'nna'],
    ['っち', 'cti'],
    ['っか', 'kxa'],
  ])('%s を %s で確定しない', (text, input) => {
    expect(acceptsRomaji({ id: text, text, tokens: createPromptTokens(text) }, input)).toBe(false);
  });
  it('誤打を捨てて同じ位置から続けられる', () => {
    const tokens = createPromptTokens('しゃ');
    const s = advance(tokens, start, 'S')!;
    expect(advance(tokens, s, 'x')).toBeNull();
    expect(remaining(tokens, s)).toBe('ha');
    expect(remaining(tokens, advance(tokens, s, 'y')!)).toBe('a');
  });
  it('全問でガイドどおりに完走できる', () => {
    for (const p of PROMPTS.flat()) expect(acceptsRomaji(p, remaining(p.tokens, start))).toBe(true);
    expect(new Set(Array.from({ length: 1200 }, (_, i) => question(i).id)).size).toBe(
      PROMPTS.flat().length,
    );
  });
});
