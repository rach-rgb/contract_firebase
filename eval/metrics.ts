export interface Confusion {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
}

const DIGITS = 10_000;
const round = (x: number) => Math.round(x * DIGITS) / DIGITS;
const ratio = (a: number, b: number) => (b === 0 ? 0 : round(a / b));

export function binaryMetrics({ tp, fp, fn, tn }: Confusion) {
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  return {
    precision,
    recall,
    f1: ratio(2 * precision * recall, precision + recall),
    accuracy: ratio(tp + tn, tp + fp + fn + tn),
  };
}

/** 95% Wilson score confidence interval for a binomial proportion k / n. */
export function wilson95(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.959963984540054;
  const p = k / n;
  const z2n = (z * z) / n;
  const denom = 1 + z2n;
  const center = (p + z2n / 2) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2n / 4) / n)) / denom;
  return [Math.max(0, round(center - half)), Math.min(1, round(center + half))];
}
