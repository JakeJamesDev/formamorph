/**
 * Gzip as streams, so neither the text nor the compressed bytes are ever held whole. Free of the DOM, so
 * workers run it.
 */

/** Text is encoded this many UTF-16 units at a time, so a record's bytes never exist whole beside its string. */
const TEXT_CHUNK = 2 ** 20;
/** Chunks folded into one Blob part once they reach this many bytes. */
const PART_BYTES = 2 ** 20;

/** `text` as UTF-8, a chunk at a time. No cut splits a surrogate pair, which would encode as two broken characters. */
function* utf8Chunks(text: string): Generator<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder();
  for (let start = 0; start < text.length;) {
    let end = start + TEXT_CHUNK;
    if ((text.charCodeAt(end - 1) & 0xfc00) === 0xd800) end += 1;
    yield encoder.encode(text.slice(start, end));
    start = end;
  }
}

/**
 * Compress `texts`, in order, into `sink`. Waits for the sink before it asks for more text, closes it at the
 * end, and aborts it when `texts` throws. Rejects with the error of whichever side failed.
 *
 * It encodes the text itself: Node's `TextEncoderStream` accepts every write while the sink is busy.
 */
export async function gzipInto(texts: AsyncIterable<string>, sink: WritableStream<Uint8Array>): Promise<void> {
  const gzip = new CompressionStream('gzip');
  const written = gzip.readable.pipeTo(sink);
  // Awaited below; this keeps a failure during the loop from counting as unhandled.
  written.catch(() => {});
  const writer = gzip.writable.getWriter();
  try {
    for await (const text of texts) {
      for (const chunk of utf8Chunks(text)) await writer.write(chunk);
    }
    await writer.close();
  } catch (error) {
    await writer.abort(error).catch(() => {});
    await written;
    throw error;
  }
  await written;
}

/** A sink that collects its bytes in a Blob. The browser holds Blob parts outside the heap. */
export function blobSink(type: string): { sink: WritableStream<Uint8Array>; blob: () => Blob } {
  const parts: Blob[] = [];
  let chunks: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  const fold = () => {
    if (chunks.length) parts.push(new Blob(chunks));
    chunks = [];
    bytes = 0;
  };
  const sink = new WritableStream<Uint8Array>({
    write(chunk) {
      chunks.push(chunk as Uint8Array<ArrayBuffer>);
      bytes += chunk.byteLength;
      if (bytes >= PART_BYTES) fold();
    },
    close: fold,
  });
  return { sink, blob: () => new Blob(parts, { type }) };
}

/** Whether `file` starts with the gzip magic bytes, whatever its name says. */
export async function isGzip(file: Blob): Promise<boolean> {
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  return first === 0x1f && second === 0x8b;
}

/** Decompress a gzip stream into a Blob of `type`. Rejects with a `TypeError` when the data is damaged or cut off. */
export async function gunzip(gzip: ReadableStream<Uint8Array<ArrayBuffer>>, type: string): Promise<Blob> {
  const { sink, blob } = blobSink(type);
  await gzip.pipeThrough(new DecompressionStream('gzip')).pipeTo(sink);
  return blob();
}
