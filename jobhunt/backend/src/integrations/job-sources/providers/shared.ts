/** States how far back a feed went, when that is short of what was asked. */
export const feedDepthNote = (name: string, oldest: Date | null, from: Date) =>
  oldest && oldest > from ? `${name}'s feed only goes back to ${oldest.toISOString().slice(0, 10)}, later than the requested start date.` : undefined;

/** Runs work over items a few at a time. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i]);
      }
    }),
  );
  return results;
}
