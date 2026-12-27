import Path from '../../src/assets/ts/path';

function equal(actual: Array<number>, expected: Array<number>) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

describe('path', function() {
  it('builds the ancestry from the root down', function() {
    const path = Path.root().child(1).child(2);
    equal(path.getAncestry(), [1, 2]);
  });

  it('caches the ancestry without letting siblings share a mutable array', function() {
    const root = Path.root();
    const first = root.child(1);
    const second = root.child(2);
    const firstAncestry = first.getAncestry();
    equal(first.getAncestry(), [1]);
    equal(second.getAncestry(), [2]);
    // computing the sibling must not have mutated the cached array
    equal(firstAncestry, [1]);
    // repeated reads hand out the very same cached array
    if (first.getAncestry() !== firstAncestry) {
      throw new Error('Expected the ancestry to be cached');
    }
  });

  it('loadFromAncestry does not consume the caller array', function() {
    const ancestry = [1, 2, 3];
    const path = Path.loadFromAncestry(ancestry);
    equal(ancestry, [1, 2, 3]);
    equal(path.getAncestry(), [1, 2, 3]);
  });
});
