import { createInitialGameState } from './domain/game';
import { readSave, SAVE_KEY } from './domain/save';

export const BACKUP_KEY = SAVE_KEY + '-backup';
export function load(storage: () => Pick<Storage, 'getItem' | 'setItem'>) {
  let raw: string | null;
  try {
    raw = storage().getItem(SAVE_KEY);
  } catch {
    return {
      state: createInitialGameState(),
      message: '保存データを読み込めないため、この島は保存されません。',
      writable: false,
    };
  }
  const { state, invalid } = readSave(raw);
  if (!invalid || raw === null) return { state, message: '', writable: true };
  try {
    storage().setItem(BACKUP_KEY, raw);
  } catch {
    return {
      state,
      message: '元のデータを退避できません。上書きを防ぐため、この島は保存されません。',
      writable: false,
    };
  }
  return {
    state,
    message: '保存データを読み取れなかったため、元のデータを退避して島を初期化しました。',
    writable: true,
  };
}
