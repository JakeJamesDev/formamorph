/**
 * The desktop backup target: files in the Documents folder. The main process does the file work
 * (`electron/backupFiles.cjs`), and the bytes cross the bridge in chunks.
 */
import { blobSink } from '@/lib/gzip';
import type { BackupBridge } from '@/lib/imageGen/desktop';
import type { BackupTarget } from './target';

/** The compressor's small chunks cross the bridge joined to about this many bytes. */
const WRITE_CHUNK = 2 ** 20;

/** One file on its way through the bridge. The file starts with its first bytes, so an empty backup makes none. */
class BridgeFile {
  private id: number | null = null;
  private chunks: Uint8Array[] = [];
  private bytes = 0;
  private over = false;
  private sending: Promise<void> = Promise.resolve();
  /** What the bridge failed with first. A sink passed to a worker hands `fill` only a copy of it. */
  failure: { error: unknown } | null = null;

  constructor(private readonly bridge: FileSender, private readonly name: string) {}

  async add(chunk: Uint8Array): Promise<void> {
    this.chunks.push(chunk);
    this.bytes += chunk.byteLength;
    if (this.bytes >= WRITE_CHUNK) await this.flush();
  }

  flush(): Promise<void> {
    this.sending = this.send();
    return this.sending;
  }

  private async send(): Promise<void> {
    if (this.over) throw new Error('This backup was given up');
    if (!this.bytes) return;
    const joined = new Uint8Array(this.bytes);
    let at = 0;
    for (const chunk of this.chunks) {
      joined.set(chunk, at);
      at += chunk.byteLength;
    }
    this.chunks = [];
    this.bytes = 0;
    try {
      this.id ??= await this.bridge.begin(this.name);
      await this.bridge.write(this.id, joined);
    } catch (error) {
      this.failure ??= { error };
      throw error;
    }
  }

  async commit(): Promise<void> {
    if (this.id !== null) await this.bridge.commit(this.id);
  }

  /** A begin still under way opens its file, so this waits for it. */
  async discard(): Promise<void> {
    this.over = true;
    await this.sending.catch(() => {});
    // What stays is a temp file, which the next start deletes.
    if (this.id !== null) await this.bridge.discard(this.id).catch(() => {});
  }
}

/** The part of the bridge that stores one file. The Android target keeps the same promises. */
export type FileSender = Pick<BackupBridge, 'begin' | 'write' | 'commit' | 'discard'>;

/** Stream `fill`'s bytes into one file through `bridge`, in joined chunks. */
export async function writeFile(bridge: FileSender, name: string, fill: (sink: WritableStream<Uint8Array>) => Promise<boolean>): Promise<boolean> {
  const file = new BridgeFile(bridge, name);
  let stored!: () => void;
  let lost!: (reason: unknown) => void;
  const allStored = new Promise<void>((resolve, reject) => { stored = resolve; lost = reject; });
  allStored.catch(() => {});
  const failed = (error: unknown): never => {
    lost(error);
    throw error;
  };
  const sink = new WritableStream<Uint8Array>({
    write: (chunk) => file.add(chunk).catch(failed),
    close: () => file.flush().then(stored, failed),
    abort: lost,
  });
  try {
    if (!await fill(sink)) {
      await file.discard();
      // A build that gave up may have missed a write that failed, even one still under way, which is no refusal.
      if (file.failure) throw file.failure.error;
      return false;
    }
    // A worker's end of the sink closes before the last chunks arrive here.
    await allStored;
    await file.commit();
    return true;
  } catch (error) {
    await file.discard();
    throw file.failure ? file.failure.error : error;
  }
}

async function readFile(bridge: BackupBridge, name: string): Promise<Blob> {
  const { sink, blob } = blobSink('application/gzip');
  const writer = sink.getWriter();
  let offset = 0;
  for (let chunk = await bridge.read(name, 0); chunk.byteLength; chunk = await bridge.read(name, offset)) {
    await writer.write(chunk);
    offset += chunk.byteLength;
  }
  await writer.close();
  return blob();
}

export const desktopTarget = (bridge: BackupBridge): BackupTarget => ({
  info: async () => ({ ...await bridge.info(), kind: 'shared' }),
  list: () => bridge.list(),
  write: (name, fill) => writeFile(bridge, name, fill),
  read: (name) => readFile(bridge, name),
  remove: (name) => bridge.remove(name),
  clearTemps: () => bridge.clearTemps(),
  marks: () => bridge.marks(),
  setMarks: (marks) => bridge.setMarks(marks),
});
