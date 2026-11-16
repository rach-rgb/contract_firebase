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
