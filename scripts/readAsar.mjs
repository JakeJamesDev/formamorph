/** The files packed in an Electron `app.asar`: `{ path, data }`. Unpacked ones are on disk beside it. */
export function readAsar(buffer) {
  const headerSize = buffer.readUInt32LE(4);
  const header = JSON.parse(buffer.toString('utf8', 16, 16 + buffer.readUInt32LE(12)));
  const start = 8 + headerSize;
  const files = [];
  const walk = (entries, folder) => {
    for (const [name, entry] of Object.entries(entries)) {
      const path = folder ? `${folder}/${name}` : name;
      if (entry.files) walk(entry.files, path);
      else if (entry.offset !== undefined) {
        const offset = start + Number(entry.offset);
        files.push({ path, data: buffer.subarray(offset, offset + entry.size) });
      }
    }
  };
  walk(header.files, '');
  return files;
}
