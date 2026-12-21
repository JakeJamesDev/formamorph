import { vi } from 'vitest';

/**
 * Lose the bytes of every file whose length is in `sizes`, from byte `from` on, as a file cut or gone from disk
 * does. A read before that point still works. Under jsdom, pass Node's `Blob`: the one a stored file comes back as.
 *
 * @returns Puts the real reads back
 */
export function loseFile(sizes: number[], from: number, FileBlob: { prototype: Blob } = Blob): () => void {
  const slice = FileBlob.prototype.slice;
  const spy = vi.spyOn(FileBlob.prototype, 'slice').mockImplementation(function (this: Blob, start = 0, end) {
    const part = slice.call(this, start, end);
    if (sizes.includes(this.size) && start >= from) {
      part.arrayBuffer = () => Promise.reject(new DOMException('The file could not be read', 'NotReadableError'));
    }
    return part;
  });
  return () => { spy.mockRestore(); };
}
