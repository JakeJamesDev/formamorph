// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import modelMove from './modelMove.cjs';

const { moveModels, cancel, countMovable, listMovable, isMovable, TEMP_SUFFIX } = modelMove;

// Real files on disk. The whole point of this module is the ORDER of copy/fsync/unlink against a real
// filesystem, which a mocked fs would assert nothing about.
let tmp;
const from = () => path.join(tmp, 'old');
const to = () => path.join(tmp, 'new');

function write(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.alloc(bytes, 7));
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-modelmove-'));
  fs.mkdirSync(from(), { recursive: true });
  fs.mkdirSync(to(), { recursive: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('isMovable / listMovable: what comes along', () => {
  it('takes models and resumable partials, leaves everything else', () => {
    expect(isMovable('a.gguf')).toBe(true);
    expect(isMovable('A.GGUF')).toBe(true);
    expect(isMovable('a.gguf.part')).toBe(true);
    expect(isMovable('a.gguf.part.json')).toBe(true); // the resume sidecar travels with its part file
    expect(isMovable('notes.txt')).toBe(false);
    expect(isMovable('a.gguf.moving')).toBe(false);
  });

  it('counts files and bytes for the prompt', () => {
    write(path.join(from(), 'a.gguf'), 100);
    write(path.join(from(), 'b.gguf.part'), 50);
    write(path.join(from(), 'readme.txt'), 999);
    expect(countMovable(from())).toEqual({ count: 2, bytes: 150 });
  });

  it('reports nothing for a folder that isn\'t there', () => {
    expect(countMovable(path.join(tmp, 'gone'))).toEqual({ count: 0, bytes: 0 });
  });
});

describe('moveModels: the happy path', () => {
  it('moves models and partials, and leaves other files behind', async () => {
    write(path.join(from(), 'a.gguf'), 100);
    write(path.join(from(), 'b.gguf.part'), 50);
    write(path.join(from(), 'notes.txt'), 10);

    const res = await moveModels({ from: from(), to: to() });

    expect(res.moved.sort()).toEqual(['a.gguf', 'b.gguf.part']);
    expect(res.skipped).toEqual([]);
    expect(fs.existsSync(path.join(to(), 'a.gguf'))).toBe(true);
    expect(fs.existsSync(path.join(from(), 'a.gguf'))).toBe(false);
    expect(fs.existsSync(path.join(from(), 'notes.txt'))).toBe(true);
  });

  it('moves a resume sidecar before the part file it describes', async () => {
    write(path.join(from(), 'b.gguf.part'), 50);
    write(path.join(from(), 'b.gguf.part.json'), 20);

    const res = await moveModels({ from: from(), to: to() });

    // A cancel between the two must never leave the part behind without its bitmap: a full-length part
    // with no sidecar reads as a finished partial and its resume throws the bytes away.
    expect(res.moved).toEqual(['b.gguf.part.json', 'b.gguf.part']);
    expect(fs.existsSync(path.join(to(), 'b.gguf.part.json'))).toBe(true);
  });

  it('preserves file contents exactly', async () => {
    const body = Buffer.from('gguf-bytes-here');
    fs.writeFileSync(path.join(from(), 'a.gguf'), body);
    await moveModels({ from: from(), to: to() });
    expect(fs.readFileSync(path.join(to(), 'a.gguf'))).toEqual(body);
  });

  it('reports progress that reaches the batch total', async () => {
    write(path.join(from(), 'a.gguf'), 100);
    write(path.join(from(), 'b.gguf'), 200);
    const seen = [];
    const res = await moveModels({ from: from(), to: to() }, (p) => seen.push(p));
    expect(res.moved).toHaveLength(2);
    expect(seen.at(-1)).toMatchObject({ movedBytes: 300, totalBytes: 300 });
  });

  it('does nothing when the folders are the same', async () => {
    write(path.join(from(), 'a.gguf'), 10);
    const res = await moveModels({ from: from(), to: from() });
    expect(res).toEqual({ moved: [], skipped: [], canceled: false });
    expect(fs.existsSync(path.join(from(), 'a.gguf'))).toBe(true);
  });

  it('creates the destination folder when it does not exist yet', async () => {
    write(path.join(from(), 'a.gguf'), 10);
    const fresh = path.join(tmp, 'brand', 'new');
    const res = await moveModels({ from: from(), to: fresh });
    expect(res.moved).toEqual(['a.gguf']);
    expect(fs.existsSync(path.join(fresh, 'a.gguf'))).toBe(true);
  });
});

describe('moveModels: smallest first', () => {
  it('moves files in size order, sidecars ahead of everything', async () => {
    write(path.join(from(), 'big.gguf'), 300);
    write(path.join(from(), 'mid.gguf'), 200);
    write(path.join(from(), 'small.gguf'), 100);
    write(path.join(from(), 'mid.gguf.part'), 150);
    write(path.join(from(), 'mid.gguf.part.json'), 500);
    const order = [];
    await moveModels({ from: from(), to: to() }, (p) => { if (order.at(-1) !== p.file) order.push(p.file); });
    expect(order).toEqual(['mid.gguf.part.json', 'small.gguf', 'mid.gguf.part', 'mid.gguf', 'big.gguf']);
  });
});

describe('moveFile: one file, for the profile merge', () => {
  it('moves the file and reports its bytes', async () => {
    write(path.join(from(), 'a.gguf'), 100);
    const seen = [];
    await modelMove.moveFile({ from: from(), to: to(), name: 'a.gguf' }, (n) => seen.push(n));
    expect(fs.existsSync(path.join(from(), 'a.gguf'))).toBe(false);
    expect(fs.statSync(path.join(to(), 'a.gguf')).size).toBe(100);
    expect(seen.at(-1)).toBe(100);
  });

  it('keeps an existing destination file and the source file, and says why', async () => {
    write(path.join(from(), 'a.gguf'), 100);
    write(path.join(to(), 'a.gguf'), 7);
    await expect(modelMove.moveFile({ from: from(), to: to(), name: 'a.gguf' })).rejects.toThrow(/already in the new folder/);
    expect(fs.statSync(path.join(to(), 'a.gguf')).size).toBe(7);
    expect(fs.statSync(path.join(from(), 'a.gguf')).size).toBe(100);
  });

  it('refuses a name that is not a model file or climbs out of the folder', async () => {
    write(path.join(from(), 'notes.txt'), 5);
    await expect(modelMove.moveFile({ from: from(), to: to(), name: 'notes.txt' })).rejects.toThrow();
    await expect(modelMove.moveFile({ from: from(), to: to(), name: '../old/a.gguf' })).rejects.toThrow();
  });
});

describe('moveModels: the source file survives anything going wrong', () => {
  // The rule this module exists to enforce. Every failure below must leave the original readable.
  it('keeps the source when the cross-volume copy fails partway', async () => {
    write(path.join(from(), 'a.gguf'), 500);
    const original = fs.readFileSync(path.join(from(), 'a.gguf'));

    // Force the EXDEV path, then break the write stream partway through it.
    vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      const e = new Error('cross-device link not permitted');
      e.code = 'EXDEV';
      throw e;
    });
    const realCreate = fs.createWriteStream;
    vi.spyOn(fs, 'createWriteStream').mockImplementation((p, o) => {
      const s = realCreate(p, o);
      setTimeout(() => s.emit('error', new Error('ENOSPC: no space left on device')), 0);
      return s;
    });

    const res = await moveModels({ from: from(), to: to() });

    expect(res.moved).toEqual([]);
    expect(res.skipped).toHaveLength(1);
    expect(fs.readFileSync(path.join(from(), 'a.gguf'))).toEqual(original);
    expect(fs.existsSync(path.join(to(), 'a.gguf'))).toBe(false);
  });

  it('leaves no half-file wearing the real name after a failed copy', async () => {
    write(path.join(from(), 'a.gguf'), 500);
    vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      const e = new Error('EXDEV');
      e.code = 'EXDEV';
      throw e;
    });
    const realCreate = fs.createWriteStream;
    vi.spyOn(fs, 'createWriteStream').mockImplementation((p, o) => {
      const s = realCreate(p, o);
      setTimeout(() => s.emit('error', new Error('boom')), 0);
      return s;
    });

    await moveModels({ from: from(), to: to() });

    // Neither the final name nor the temp is left lying around.
    expect(fs.readdirSync(to())).toEqual([]);
    expect(fs.readdirSync(to()).some((f) => f.endsWith(TEMP_SUFFIX))).toBe(false);
  });

  it('leaves no temp behind when the destination file appears only after the copy has failed', async () => {
    // `createWriteStream` opens its descriptor asynchronously, so a failure can reach the cleanup before
    // the temp exists — the unlink finds nothing, the open lands afterwards, and the orphan is left for
    // good. The case above times its failure with setTimeout, which usually loses that race and only
    // strands a file under load; this stand-in makes the late open explicit, so the ordering is fixed
    // rather than a matter of machine speed. It writes the same real file to the same real path.
    class LateOpenWrite extends Writable {
      constructor(file) { super(); this.file = file; }
      _write(_chunk, _enc, cb) { cb(); }
      _destroy(err, cb) {
        // A pending open still creates the file after the stream is torn down; 'close' follows it.
        setImmediate(() => { fs.writeFileSync(this.file, ''); cb(err); });
      }
    }

    write(path.join(from(), 'a.gguf'), 500);
    vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      const e = new Error('EXDEV');
      e.code = 'EXDEV';
      throw e;
    });
    vi.spyOn(fs, 'createWriteStream').mockImplementation((p) => {
      const s = new LateOpenWrite(p);
      process.nextTick(() => s.emit('error', new Error('boom')));
      return s;
    });

    await moveModels({ from: from(), to: to() });
    // Let the late open land: an orphan created after the move returns is still an orphan.
    await new Promise((r) => setImmediate(r));

    expect(fs.readdirSync(to())).toEqual([]);
    // And the source is still whole — cleanup timing must never cost the original.
    expect(fs.existsSync(path.join(from(), 'a.gguf'))).toBe(true);
  });

  it('cleans up the temp when the copy lands but the final rename fails', async () => {
    // The copy itself succeeds here — no stream error — so the failure lands on the rename that gives the
    // temp its real name. Nothing else ever collects a stranded `.moving`: isMovable excludes it, so an
    // orphan would sit at full model size in the destination forever.
    write(path.join(from(), 'a.gguf'), 500);
    vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      const e = new Error('EXDEV');
      e.code = 'EXDEV';
      throw e;
    });

    const res = await moveModels({ from: from(), to: to() });

    expect(res.moved).toEqual([]);
    expect(res.skipped.map((s) => s.file)).toEqual(['a.gguf']);
    expect(fs.readdirSync(to())).toEqual([]);
    expect(fs.existsSync(path.join(from(), 'a.gguf'))).toBe(true); // source never at risk
  });

  it('skips a file whose name is already taken in the destination, keeping both', async () => {
    write(path.join(from(), 'a.gguf'), 10);
    write(path.join(to(), 'a.gguf'), 20);

    const res = await moveModels({ from: from(), to: to() });

    expect(res.moved).toEqual([]);
    expect(res.skipped[0]).toMatchObject({ file: 'a.gguf' });
    expect(fs.statSync(path.join(from(), 'a.gguf')).size).toBe(10); // source untouched
    expect(fs.statSync(path.join(to(), 'a.gguf')).size).toBe(20); // destination not clobbered
  });

  it('carries on past a failure instead of abandoning the batch', async () => {
    write(path.join(from(), 'a.gguf'), 10);
    write(path.join(from(), 'b.gguf'), 10);
    write(path.join(to(), 'a.gguf'), 10); // collides, so a.gguf is skipped

    const res = await moveModels({ from: from(), to: to() });

    expect(res.skipped.map((s) => s.file)).toEqual(['a.gguf']);
    expect(res.moved).toEqual(['b.gguf']);
  });

  it('reports every file as skipped when the destination cannot be created', async () => {
    write(path.join(from(), 'a.gguf'), 10);
    vi.spyOn(fs, 'mkdirSync').mockImplementation(() => { throw new Error('EACCES: permission denied'); });

    const res = await moveModels({ from: from(), to: path.join(tmp, 'nope') });

    expect(res.moved).toEqual([]);
    expect(res.skipped.map((s) => s.file)).toEqual(['a.gguf']);
    expect(fs.existsSync(path.join(from(), 'a.gguf'))).toBe(true);
  });
});

describe('moveModels: cancel', () => {
  it('stops the batch and accounts for every file that stayed', async () => {
    write(path.join(from(), 'a.gguf'), 10);
    write(path.join(from(), 'b.gguf'), 10);
    write(path.join(from(), 'c.gguf'), 10);

    // Cancel as soon as the first file lands, so the rest are never attempted.
    const res = await moveModels({ from: from(), to: to() }, () => cancel());

    expect(res.canceled).toBe(true);
    expect(res.moved).toHaveLength(1);
    // Nothing is unaccounted for: the result names all three either way.
    expect(res.moved.length + res.skipped.length).toBe(3);
    expect(res.skipped.every((s) => s.reason === 'Canceled')).toBe(true);
    for (const s of res.skipped) expect(fs.existsSync(path.join(from(), s.file))).toBe(true);
  });

  it('starts fresh on the next run rather than staying canceled', async () => {
    write(path.join(from(), 'a.gguf'), 10);
    write(path.join(from(), 'b.gguf'), 10);
    await moveModels({ from: from(), to: to() }, () => cancel());

    const res = await moveModels({ from: from(), to: to() });
    expect(res.canceled).toBe(false);
    expect(fs.readdirSync(from())).toEqual([]);
  });
});
