import * as http from 'http';

import * as WebSocket from 'ws';

import DataBackend, { InMemory } from '../src/shared/data_backend';
import logger from '../src/shared/utils/logger';

import { SQLiteBackend } from './data_backends';

type SocketServerOptions = {
  db?: string,
  dbfolder?: string,
  password?: string,
  path?: string,
};

export default function makeSocketServer(server: http.Server, options: SocketServerOptions) {
  const wss = new WebSocket.Server({ server, path: options.path });

  const dbs: {[docname: string]: DataBackend} = {};
  const clients: {[docname: string]: string} = {};
  type SearchIndex = {
    text: {[row: number]: string},
    normalizedText: {[row: number]: string},
    children: {[row: number]: number[]},
  };
  const indexes: {[docname: string]: SearchIndex} = {};

  // The socket DocumentStore is created without a docname, so it writes
  // unprefixed `save:` keys; the search index must read those same keys.
  const SAVE_KEY_PREFIX = 'save:';

  async function getIndex(docname: string, db: DataBackend): Promise<SearchIndex> {
    if (indexes[docname]) { return indexes[docname]; }
    const index: SearchIndex = { text: {}, normalizedText: {}, children: {} };
    const prefix = SAVE_KEY_PREFIX;
    const lastId = Number(await db.get(`${prefix}lastID`) || '0');
    for (let start = 0; start <= lastId; start += 500) {
      const end = Math.min(lastId + 1, start + 500);
      await Promise.all(Array.from({ length: end - start }, async (_, offset) => {
        const row = start + offset;
        const [lineValue, childrenValue] = await Promise.all([
          db.get(`${prefix}${row}:line`), db.get(`${prefix}${row}:children`),
        ]);
        if (lineValue !== null) {
          let line: any = lineValue;
          try { line = JSON.parse(lineValue); } catch (_) { /* legacy text value */ }
          index.text[row] = Array.isArray(line) ? line.join('') : String(line);
          index.normalizedText[row] = index.text[row].toLowerCase();
        }
        if (childrenValue !== null) {
          try { index.children[row] = JSON.parse(childrenValue); } catch (_) { index.children[row] = []; }
        }
      }));
    }
    indexes[docname] = index;
    return index;
  }

  function search(index: SearchIndex, query: string, root: number[], caseSensitive: boolean, limit: number) {
    const terms = query.split(/\s/g).filter(Boolean).map(term => caseSensitive ? term : term.toLowerCase());
    const matches: Array<{path: number[], matches: number[]}> = [];
    const ancestry = root.slice();
    const rootRow = ancestry.length ? ancestry[ancestry.length - 1] : 0;
    const visited: {[row: number]: boolean} = {};
    // `path` tracks the absolute ancestry (getAncestry) of the row being
    // visited, which is exactly what Path.loadFromAncestry expects on the
    // client. It starts as the search root's own ancestry, so a global search
    // (root = []) is not prefixed with the root row.
    const path = ancestry.slice();
    function visit(row: number) {
      if (visited[row] || matches.length >= limit) { return; }
      visited[row] = true;
      const text = caseSensitive ? (index.text[row] || '') : (index.normalizedText[row] || '');
      const offsets: number[] = [];
      const found = terms.every(term => {
        const at = text.indexOf(term);
        if (at < 0) { return false; }
        for (let i = at; i < at + term.length; i++) { offsets.push(i); }
        return true;
      });
      if (found) { matches.push({ path: path.slice(), matches: offsets }); }
      (index.children[row] || []).forEach(child => {
        path.push(child);
        visit(child);
        path.pop();
      });
    }
    visit(rootRow);
    return matches;
  }

  async function getBackend(docname: string): Promise<DataBackend> {
    if (docname in dbs) {
      return dbs[docname];
    }
    let db: DataBackend;
    if (options.db === 'sqlite') {
      let filename;
      if (options.dbfolder) {
        filename = `${options.dbfolder}/${docname || 'vimflowy'}.sqlite`;
        logger.info('Using sqlite database: ', filename);
      } else {
        filename = ':memory:';
        logger.warn('Using in-memory sqlite database');
      }
      const sql_db = new SQLiteBackend();
      await sql_db.init(filename);
      db = sql_db;
    } else {
      logger.info('Using in-memory database');
      db = new InMemory();
    }
    dbs[docname] = db;
    return db;
  }

  function broadcast(message: Object): void {
    wss.clients.forEach(client => {
      client.send(JSON.stringify(message));
    });
  }

  wss.on('connection', function connection(ws) {
    logger.info('New socket connection!');
    let authed = false;
    let docname: string | null = null;
    ws.on('message', async (msg_string) => {
      logger.debug('received message: %s', msg_string);
      const msg = JSON.parse(msg_string);

      function respond(result: { value?: any, error: string | null }) {
        ws.send(JSON.stringify({
          type: 'callback',
          id: msg.id,
          result: result,
        }));
      }

      if (msg.type === 'join') {
        if (options.password) {
          if (msg.password !== options.password) {
            return respond({ error: 'Wrong password!' });
          }
        }
        authed = true;
        docname = msg.docname;
        await getIndex(msg.docname, await getBackend(msg.docname));
        clients[msg.docname] = msg.clientId;
        // TODO: only broadcast to client on this document?
        broadcast({
          type: 'joined',
          clientId: msg.clientId,
          docname: msg.docname,
        });
        return respond({ error: null });
      }

      if (!authed) {
        return respond({ error: 'Not authenticated!' });
      }
      if (docname == null) {
        throw new Error('No docname!');
      }
      if (msg.clientId !== clients[docname]) {
        return respond({ error: 'Other client connected!' });
      }
      const db = await getBackend(docname);

      if (msg.type === 'get') {
        const value = await db.get(msg.key);
        logger.debug('got', msg.key, value);
        respond({ value: value, error: null });
      } else if (msg.type === 'set') {
        const index = await getIndex(docname, db);
        const prefix = SAVE_KEY_PREFIX;
        if (msg.key.indexOf(prefix) === 0) {
          const match = msg.key.slice(prefix.length).match(/^(\d+):(line|children)$/);
          if (match) {
            const row = Number(match[1]);
            let value: any = msg.value;
            try { value = JSON.parse(msg.value); } catch (_) { /* legacy text value */ }
            if (match[2] === 'line') {
              index.text[row] = Array.isArray(value) ? value.join('') : String(value || '');
              index.normalizedText[row] = index.text[row].toLowerCase();
            } else if (Array.isArray(value)) { index.children[row] = value; }
          }
        }
        await db.set(msg.key, msg.value);
        logger.debug('set', msg.key, msg.value);
        respond({ error: null });
      } else if (msg.type === 'search') {
        const index = await getIndex(docname, db);
        respond({ value: search(index, msg.query, msg.root || [], !!msg.caseSensitive, Math.min(msg.limit || 10, 10)), error: null });
      }
    });

    ws.on('close', () => {
      logger.info('Socket connection closed!');
      // TODO: clean up stuff?
    });
  });
  return server;
}
