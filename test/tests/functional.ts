import { promiseDebounce } from '../../src/assets/ts/utils/functional';

function assertEqual(actual: unknown, expected: unknown) {
  if (actual !== expected) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

describe('promiseDebounce', function() {
  it('runs again after fn rejects instead of staying stuck', async function() {
    let attempts = 0;
    const fn = async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('boom');
      }
    };
    const debounced = promiseDebounce(fn);

    debounced();
    await new Promise(resolve => setTimeout(resolve, 50));
    assertEqual(attempts, 1);

    // The rejected run must not leave the debounce wedged: the next call runs again.
    debounced();
    await new Promise(resolve => setTimeout(resolve, 50));
    assertEqual(attempts, 2);
  });
});
