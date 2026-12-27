export const initialQuality = { level: 2, stable: 0, delay: 6, spike: false };
export type Quality = typeof initialQuality;
// 同じ間隔の30 Hzは描画負荷とは区別する。再昇格に失敗したら待つ時間を延ばす。
export function adjustQuality(q: Quality, mean: number, min: number, max: number): Quality {
  const capped = mean >= 31 && mean <= 35 && max - min < 3;
  if (mean > 24 && min < 20 && max >= 250 && !q.spike) return { ...q, spike: true, stable: 0 };
  if (mean > 24 && !capped && q.level > 0)
    return { spike: false, level: q.level - 1, stable: 0, delay: Math.min(80, q.delay * 2) };
  if (mean >= 17.7 || q.level === 2) return { ...q, spike: false, stable: 0 };
  if (q.stable + 1 < q.delay) return { ...q, spike: false, stable: q.stable + 1 };
  return { ...q, level: q.level + 1, stable: 0 };
}
