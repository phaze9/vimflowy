import TestCase from '../testcase';
import * as Todo from '../../src/plugins/todo';
import '../../src/assets/ts/plugins';

const toggleStrikethroughKey = 'ctrl+enter';
const toggleStrikethroughMetaKey = 'meta+enter';

describe('todo', function() {
  it('works with meta+enter in NORMAL and INSERT modes', async function() {
    let t = new TestCase([
      'a line',
      'another line',
    ], {plugins: [Todo.pluginName]});
    t.sendKey(toggleStrikethroughMetaKey);
    t.expect([
      '~~a line~~',
      'another line',
    ]);

    t.sendKey(toggleStrikethroughMetaKey);
    t.expect([
      'a line',
      'another line',
    ]);

    t.sendKey('i');
    t.sendKey(toggleStrikethroughMetaKey);
    t.expect([
      '~~a line~~',
      'another line',
    ]);
    t.sendKey('esc');

    t.sendKey('u');
    t.expect([
      'a line',
      'another line',
    ]);
    await t.done();
  });

  it('works in basic case', async function() {
    let t = new TestCase([
      'a line',
      'another line',
    ], {plugins: [Todo.pluginName]});
    t.sendKey(toggleStrikethroughKey);
    t.expect([
      '~~a line~~',
      'another line',
    ]);

    t.sendKey(toggleStrikethroughKey);
    t.expect([
      'a line',
      'another line',
    ]);

    t.sendKey('u');
    t.expect([
      '~~a line~~',
      'another line',
    ]);

    t.sendKey('u');
    t.expect([
      'a line',
      'another line',
    ]);
    await t.done();
  });

  it('works in visual line', async function() {
    let t = new TestCase([
      'a line',
      '~~another line~~',
    ], {plugins: [Todo.pluginName]});
    t.sendKeys('Vj');
    t.sendKey(toggleStrikethroughKey);
    t.expect([
      '~~a line~~',
      '~~another line~~',
    ]);

    t.sendKeys('Vk');
    t.sendKey(toggleStrikethroughKey);
    t.expect([
      'a line',
      'another line',
    ]);

    t.sendKeys('Vj');
    t.sendKey(toggleStrikethroughKey);
    t.expect([
      '~~a line~~',
      '~~another line~~',
    ]);

    t.sendKey('u');
    t.expect([
      'a line',
      'another line',
    ]);

    t.sendKey('u');
    t.expect([
      '~~a line~~',
      '~~another line~~',
    ]);

    t.sendKey('u');
    t.expect([
      'a line',
      '~~another line~~',
    ]);

    t.sendKeys(['g', 'g']);
    t.sendKeys('Vj');
    t.sendKey(toggleStrikethroughMetaKey);
    t.expect([
      '~~a line~~',
      '~~another line~~',
    ]);
    await t.done();
  });
});
