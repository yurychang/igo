export const letters = "ABCDEFGHJKLMNOPQRST";
export function coordinate(p: number, n: number) {
  return letters[p % n] + (n - Math.floor(p / n));
}
