// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { randomBytes } from 'node:crypto';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { writeBackup } from './backupWrite';
import { STORE_TARGETS } from './backupRestore';
import { blobSink } from './gzip';

setFlagsFromString('--expose-gc');
const collectGarbage = runInNewContext('gc') as () => void;

const MB = 2 ** 20;
const RECORDS = 12;
const RECORD_BYTES = 2 * MB;

/** Bytes still in use after a collection: the JS heap plus its buffers. */
const inUse = () => {
  collectGarbage();
  const { heapUsed, arrayBuffers } = process.memoryUsage();
  return heapUsed + arrayBuffers;
};

const { encode } = TextEncoder.prototype;
afterEach(() => { TextEncoder.prototype.encode = encode; });

describe('memory while a large backup is built', () => {
  it('stays near one record, however large the library', async () => {
    const target = STORE_TARGETS.entities;
    const db = await target.open();
    const ids = Array.from({ length: RECORDS }, (_, n) => `e${n}`);
    // Random base64, as embedded images are, so the compressed file is about as large as the library.
    for (const id of ids) {
      await target.write(db, [{ id, data: { images: [randomBytes(RECORD_BYTES * 0.75).toString('base64')] } }]);
    }
    db.close();
    // Sampled as each record is encoded, when its object, text and bytes can all be alive. Replaced by hand:
    // a spy would keep every call's text and bytes.
    const samples: number[] = [];
    TextEncoder.prototype.encode = function (this: TextEncoder, text) {
      if (text && text.length > MB / 4) samples.push(inUse());
      return encode.call(this, text);
    };
    let written = 0;
    const sink = new WritableStream<Uint8Array>({ write: (chunk) => { written += chunk.byteLength; } });

    await writeBackup({ entities: new Set(ids) }, '2026-12-20T00:00:00.000Z', sink);
    // The later half against the memory after the build: the seeding's own leftovers blur the start.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const after = inUse();
    const held = Math.max(...samples.slice(samples.length / 2)) - after;

    expect(samples.length).toBeGreaterThanOrEqual(RECORDS);
    expect(written).toBeGreaterThan(RECORDS * RECORD_BYTES * 0.7);
    // One record is alive as its object, its text and its bytes, which measures 2.1 times its size.
    expect(held).toBeLessThan(RECORD_BYTES * 4);
  });

  it('keeps no compressed chunk once it is in a Blob part', async () => {
    // Node counts a Blob's bytes with the buffers, where a browser holds them outside, so this counts chunks.
    const { sink, blob } = blobSink('application/gzip');
    const writer = sink.getWriter();
    const chunks: WeakRef<Uint8Array>[] = [];
    for (let n = 0; n < 64; n++) {
      const chunk = new Uint8Array(MB / 8);
      chunks.push(new WeakRef(chunk));
      await writer.write(chunk);
    }
    // A WeakRef holds its target until the current task ends.
    await new Promise((resolve) => setTimeout(resolve));
    collectGarbage();
    const alive = chunks.filter((ref) => ref.deref()).length;
    await writer.close();

    expect(alive).toBeLessThanOrEqual(8);
    expect(blob()).toMatchObject({ size: 8 * MB, type: 'application/gzip' });
  });
});
