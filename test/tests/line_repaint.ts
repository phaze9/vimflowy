import BlockComponent from '../../src/assets/ts/components/block';
import { CursorsInfoTree } from '../../src/assets/ts/cursor';
import Path from '../../src/assets/ts/path';
import { InMemorySession } from '../../src/assets/ts/session';

function assertEqual(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

describe('block repaint', function() {
  function makeProps(session: InMemorySession) {
    return {
      session,
      path: Path.root(),
      cached: null,
      cursorsTree: new CursorsInfoTree(Path.rootRow()),
      cursorBetween: false,
      onCharClick: undefined,
      onLineClick: undefined,
      onBulletClick: undefined,
      topLevel: true,
      fetchData: () => undefined,
    };
  }

  it('repaints the block when the palette changes', function() {
    const session = new InMemorySession();
    const props = makeProps(session);
    const component = new BlockComponent(props);
    component.render();

    session.clientStore.setClientSetting('themeMode', 'dark');
    assertEqual(component.shouldComponentUpdate(props), true);
  });

  it('skips the block when nothing changed', function() {
    const session = new InMemorySession();
    const props = makeProps(session);
    const component = new BlockComponent(props);
    component.render();

    assertEqual(component.shouldComponentUpdate(props), false);
  });

  it('skips the block when only unrelated props change identity', function() {
    const session = new InMemorySession();
    const props = makeProps(session);
    const component = new BlockComponent(props);
    component.render();

    const nextProps = Object.assign({}, props, {
      cursorsTree: new CursorsInfoTree(Path.rootRow()),
      fetchData: () => undefined,
    });
    assertEqual(component.shouldComponentUpdate(nextProps), false);
  });
});
