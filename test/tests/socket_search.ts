import * as http from 'http';
import { AddressInfo } from 'net';

import makeSocketServer from '../../server/socket_server';
import { ClientSocketBackend } from '../../src/assets/ts/data_backend';
import { DocumentStore } from '../../src/assets/ts/datastore';
import Document from '../../src/assets/ts/document';
import Path from '../../src/assets/ts/path';
import { SerializedBlock } from '../../src/assets/ts/types';

// Regression tests for server-side search over the socket backend
// (commit 69e437b "Add in-memory socket server search").
//
// Two defects made vimflowy-server search return nothing to the client:
//  A) search() prefixed every result path with the search root row, so a
//     global search (root = []) emitted paths like [0, 5] which
//     Path.loadFromAncestry cannot rebuild (root.child(0) asserts).
//  B) the server indexed `${docname}save:` keys while the socket
//     DocumentStore writes unprefixed `save:` keys, so any named document
//     produced an empty index and zero results.

describe('socket server search', function() {
  this.timeout(60000);

  let server: http.Server | null = null;
  let backend: ClientSocketBackend | null = null;

  const DOC: Array<SerializedBlock> = [
    { text: 'apple pie recipe', children: [{ text: 'apple tart' }] },
    { text: 'banana bread' },
    { text: 'cherry apple crumble' },
  ];

  afterEach(function() {
    if (backend) {
      const ws = (backend as any).ws;
      if (ws) {
        ws.onclose = null;
        ws.onerror = null;
        ws.onopen = null;
        ws.onmessage = null;
        try { ws.close(); } catch (_) { /* ignore */ }
      }
      backend = null;
    }
    if (server) {
      try { server.close(); } catch (_) { /* ignore */ }
      server = null;
    }
  });

  async function startServer(): Promise<string> {
    server = http.createServer();
    makeSocketServer(server, { db: 'memory', path: '/socket' });
    await new Promise<void>((resolve) => {
      server!.listen(0, '127.0.0.1', () => resolve());
    });
    const port = (server.address() as AddressInfo).port;
    return `ws://127.0.0.1:${port}`;
  }

  async function connectAndLoad(
    host: string,
    docname: string,
    rows: Array<SerializedBlock>,
  ): Promise<Document> {
    backend = new ClientSocketBackend();
    await backend.init(host, '', docname);
    const doc = new Document(new DocumentStore(backend));
    await doc.load(rows);
    return doc;
  }

  it('global search returns rebuildable paths and finds all matches', async function() {
    const host = await startServer();
    const doc = await connectAndLoad(host, '', DOC);

    const raw = await backend!.search('apple', [], false, 10);
    console.log('RAW global search result:', JSON.stringify(raw));

    const results = await doc.search(Path.root(), 'apple');
    const ancestries = results.map((r) => r.path.getAncestry());
    console.log('doc.search global ancestries:', JSON.stringify(ancestries));

    if (ancestries.length !== 3) {
      throw new Error(`expected 3 global results, got ${ancestries.length}`);
    }
    for (const anc of ancestries) {
      if (anc.length > 0 && anc[0] === Path.rootRow()) {
        throw new Error(`result path must not be root-prefixed: ${JSON.stringify(anc)}`);
      }
    }
  });

  it('local search within a subtree returns correct paths', async function() {
    const host = await startServer();
    const doc = await connectAndLoad(host, '', DOC);

    const children = await doc.getChildren(doc.root);
    const subtree = children[0]; // 'apple pie recipe'
    const results = await doc.search(subtree, 'apple');
    const ancestries = results.map((r) => r.path.getAncestry());
    console.log('doc.search local ancestries:', JSON.stringify(ancestries));

    if (ancestries.length !== 2) {
      throw new Error(`expected 2 local results, got ${ancestries.length}`);
    }
  });

  it('named document search works (index prefix matches client keys)', async function() {
    const host = await startServer();
    const doc = await connectAndLoad(host, 'mydoc', DOC);

    const raw = await backend!.search('apple', [], false, 10);
    console.log('RAW named-doc search result:', JSON.stringify(raw));

    const results = await doc.search(Path.root(), 'apple');
    const ancestries = results.map((r) => r.path.getAncestry());
    console.log('named-doc ancestries:', JSON.stringify(ancestries));

    if (ancestries.length !== 3) {
      throw new Error(`expected 3 named-doc results, got ${ancestries.length}`);
    }
  });
});
