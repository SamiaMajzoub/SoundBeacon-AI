import { describe, expect, it } from '@jest/globals';

import { createRunGuard } from '@/services/runGuard';

describe('run guard', () => {
  it('stops a loop from an earlier start when listening restarts quickly', () => {
    const guard = createRunGuard();
    const first = guard.begin();
    guard.end();
    const second = guard.begin();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });

  it('stops the current loop when listening stops', () => {
    const guard = createRunGuard();
    const loop = guard.begin();
    guard.end();
    expect(loop()).toBe(false);
  });
});
