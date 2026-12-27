import { describe, expect, it, vi, afterEach } from 'vitest';
import { extendRoad } from '../src/domain/city';
import { mapKey } from '../src/domain/input';
import { createAudio } from '../src/audio';

describe('建設の操作', () => {
  const plain = {
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
  };
  it('ブラウザのショートカットを残し、修飾キー付きの取り消しだけを受け付ける', () => {
    for (const mod of ['ctrlKey', 'metaKey']) {
      for (const key of ['r', 'ArrowLeft', 'Backspace', 'Enter'])
        expect(mapKey({ ...plain, [mod]: true, key })).toBeNull();
      expect(mapKey({ ...plain, [mod]: true, key: 'z' })).toBe('z');
      expect(mapKey({ ...plain, [mod]: true, shiftKey: true, key: 'Z' })).toBeNull();
    }
    expect(mapKey({ ...plain, altKey: true, key: 'r' })).toBeNull();
    expect(mapKey({ ...plain, key: 'r' })).toBe('r');
    expect(mapKey({ ...plain, key: 'Backspace' })).toBe('Delete');
    expect(mapKey({ ...plain, key: 'Delete' })).toBe('Delete');
  });
  it('まとめて届いたU字の全点をつなぎ、確定前の経路は変更しない', () => {
    const before = [{ x: 0, z: 0 }];
    const next = extendRoad(before, [
      { x: 0, z: 2 },
      { x: 2, z: 2 },
      { x: 2, z: 0 },
    ]);
    expect(next.map(({ x, z }) => [x, z])).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
      [2, 1],
      [2, 0],
    ]);
    expect(extendRoad(next, [{ x: 2, z: 0 }])).toBe(next);
    expect(before).toEqual([{ x: 0, z: 0 }]);
  });
});

describe('効果音の準備', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('打鍵では初期化せず、出力切替時に一時停止しても最初の音が鳴る', async () => {
    const start = vi.fn(),
      resume = vi.fn(),
      create = vi.fn();
    let finish!: () => void;
    const output = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const ramp = {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    };
    class Context {
      state = 'suspended';
      currentTime = 0;
      constructor() {
        create();
      }
      setSinkId() {
        return output.then(() => {
          this.state = 'suspended';
        });
      }
      resume() {
        resume();
        this.state = 'running';
        return Promise.resolve();
      }
      createOscillator() {
        return { frequency: ramp, connect: (node: unknown) => node, start, stop: vi.fn() };
      }
      createGain() {
        return { gain: ramp, connect: vi.fn() };
      }
      close() {
        this.state = 'closed';
        return Promise.resolve();
      }
    }
    vi.stubGlobal('AudioContext', Context);
    const audio = createAudio();
    await audio.play('key');
    expect(create).not.toHaveBeenCalled();
    const prepared = audio.prepare();
    expect(create).toHaveBeenCalledOnce();
    expect(resume).not.toHaveBeenCalled();
    const playing = audio.play('key');
    expect(resume).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
    finish();
    await Promise.all([prepared, playing]);
    expect(start).toHaveBeenCalledOnce();
    await audio.close();
    await audio.play('key');
    expect(create).toHaveBeenCalledOnce();
    await audio.prepare();
    await audio.play('key');
    expect(create).toHaveBeenCalledTimes(2);
    expect(start).toHaveBeenCalledTimes(2);
  });
});
