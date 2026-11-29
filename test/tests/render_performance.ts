import * as React from 'react';
import BlockComponent, { RowComponent } from '../../src/assets/ts/components/block';
import { CachedRowInfo } from '../../src/assets/ts/document';
import { CursorsInfoTree } from '../../src/assets/ts/cursor';
import Path from '../../src/assets/ts/path';
import { InMemorySession } from '../../src/assets/ts/session';

const assert = {
  equal(actual: unknown, expected: unknown) {
    if (actual !== expected) { throw new Error('Expected equal values'); }
  },
  notEqual(actual: unknown, expected: unknown) {
    if (actual === expected) { throw new Error('Expected different values'); }
  },
};

function cachedRow(row: number, children: Array<CachedRowInfo> = []): CachedRowInfo {
  return new CachedRowInfo(row, {
    line: ['x'], collapsed: false, parentRows: [Path.rootRow()],
    childRows: children.map(child => child.row), pluginData: {},
  }, children);
}

function cursorTree(row: number, col = 0) {
  const tree = new CursorsInfoTree(Path.rootRow());
  tree.getChild(row).markCursor(col);
  return tree;
}

describe('outline rendering work', function() {
  function fixture() {
    const session = new InMemorySession();
    const children = Array.from({length: 2000}, (_, index) => cachedRow(index + 1));
    const cached = cachedRow(Path.rootRow(), children);
    const props: React.ComponentProps<typeof BlockComponent> = {
      session, cached, path: Path.root(), cursorsTree: cursorTree(1),
      cursorBetween: false, topLevel: true,
      onCharClick: undefined, onLineClick: undefined, onBulletClick: undefined,
      fetchData: () => undefined,
    };
    const component = new BlockComponent(props);
    const render = (next = props) => {
      // Simulate React delivering props while retaining the mounted component's caches.
      Object.assign(component, {props: next});
      const node = component.render() as React.ReactElement;
      const blocks = node.props.children as Array<React.ReactElement>;
      const childBlock = blocks.find(block => block.key === 'children');
      return childBlock === undefined ? [] : childBlock.props.children as Array<React.ReactElement>;
    };
    return {session, children, props, component, render};
  }

  it('reuses 1,999 sibling elements when moving within one of 2,000 visible rows', function() {
    const {props, render} = fixture();
    const before = render();
    const after = render({...props, cursorsTree: cursorTree(1, 1)});
    assert.notEqual(after[0], before[0]);
    assert.equal(after.filter((element, index) => element === before[index]).length, 1999);
  });

  it('refreshes both the old and new cursor rows, and only the edited row after typing', function() {
    const {props, children, render} = fixture();
    const before = render();
    const next = {...props, cursorsTree: cursorTree(2)};
    const moved = render(next);
    assert.notEqual(moved[0], before[0]);
    assert.notEqual(moved[1], before[1]);
    assert.equal(moved[2], before[2]);
    const changed = children.slice();
    changed[1] = changed[1].setLine(['y']);
    const edited = render({...next, cached: cachedRow(Path.rootRow(), changed)});
    assert.notEqual(edited[1], moved[1]);
    assert.equal(edited[0], moved[0]);
    assert.equal(edited[1999], moved[1999]);
  });

  it('invalidates reused elements for theme, interaction and path changes', function() {
    const {props, session, render} = fixture();
    const before = render();
    session.clientStore.setClientSetting('themeMode', 'dark');
    const themed = render();
    assert.notEqual(themed[1999], before[1999]);
    const interactive = {...props, onLineClick: () => undefined};
    const clicked = render(interactive);
    assert.notEqual(clicked[1999], themed[1999]);
    const zoomed = render({...interactive, path: Path.root().child(3000)});
    assert.notEqual(zoomed[1999], clicked[1999]);
  });

  it('reuses all descendants while editing their parent, and refreshes collapsed children on expansion', function() {
    const {props, children, render} = fixture();
    const path = Path.root().child(3000);
    const tree = new CursorsInfoTree(Path.rootRow());
    tree.getChild(3000).markCursor(0);
    const parent = {...props, path, topLevel: false, cached: cachedRow(3000, children),
      cursorsTree: tree.getChild(3000)};
    const before = render(parent);
    const moved = new CursorsInfoTree(Path.rootRow());
    moved.getChild(3000).markCursor(1);
    assert.equal(render({...parent, cursorsTree: moved.getChild(3000)}), before);
    assert.equal(render({...parent, cached: parent.cached.setCollapsed(true)}).length, 0);
    const expanded = render(parent);
    assert.equal(expanded.length, 2000);
    assert.notEqual(expanded[0], before[0]);
  });

  it('keeps the active row eligible for plugin rendering even when the cursor stays put', function() {
    const {props, render} = fixture();
    const before = render();
    const after = render({...props, cursorsTree: cursorTree(1)});
    assert.notEqual(before[0], after[0]);
    assert.equal(before[1], after[1]);
  });

  it('skips ancestor text when only descendants change', function() {
    const session = new InMemorySession();
    const cached = cachedRow(1, [cachedRow(2)]);
    const props = {
      session, cached, path: Path.root().child(1),
      cursorsTree: new CursorsInfoTree(Path.rootRow()), cursorBetween: false,
      onClick: undefined, onCharClick: undefined, style: {},
    };
    const row = new RowComponent(props);
    row.render();
    assert.equal(row.shouldComponentUpdate({...props, cached: cached.setChildren([cachedRow(2)])}), false);
    assert.equal(row.shouldComponentUpdate({...props, cached: cached.setLine(['y'])}), true);
    assert.equal(row.shouldComponentUpdate({...props, cached: cached.setPluginData({todo: true})}), true);
    session.clientStore.setClientSetting('themeMode', 'dark');
    assert.equal(row.shouldComponentUpdate(props), true);
  });

  it('compares cursor and visual selections without confusing cloned paths', function() {
    const first = cursorTree(1);
    const same = cursorTree(1);
    assert.equal(first.sameSelection(same), true);
    same.getChild(2).markVisual();
    assert.equal(first.sameSelection(same), false);
    assert.equal(first.sameSelection(cursorTree(1, 1)), false);
    const clone = new CursorsInfoTree(Path.rootRow());
    clone.getChild(3).getChild(1).markCursor(0);
    assert.equal(first.sameSelection(clone), false);
  });
});
