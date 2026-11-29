export function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function randInt(maxExclusive: number): number {
  return Math.floor(Math.random() * maxExclusive);
}

export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function randIntRange(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

