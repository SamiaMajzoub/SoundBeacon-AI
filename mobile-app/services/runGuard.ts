// Each recording loop gets its own token. If listening stops and starts again while an old loop
// is still waiting for its clip (e.g. the app went to the background for a moment), the old loop
// sees its token is stale and exits instead of recording alongside the new one.
export function createRunGuard() {
  let current = 0;
  return {
    begin(): () => boolean {
      const mine = ++current;
      return () => mine === current;
    },
    end(): void {
      current += 1;
    },
  };
}
