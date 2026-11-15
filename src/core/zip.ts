/** Minimal ZIP writer: stored (uncompressed) entries, UTF-8 names. Enough for a few small text files. */

export interface ZipFile {
  name: string;
  content: string;
}

const encoder = new TextEncoder();
const UTF8_FLAG = 0x0800;
// 1980-01-01 00:00, the earliest DOS timestamp, keeps the archive reproducible.
const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1;

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Little-endian header made of [byteLength, value] fields. */
function fields(...spec: [number, number][]): Uint8Array {
  const out = new Uint8Array(spec.reduce((n, [len]) => n + len, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [len, value] of spec) {
    if (len === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value >>> 0, true);
    at += len;
  }
  return out;
}

export function buildZip(files: readonly ZipFile[]): Uint8Array<ArrayBuffer> {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.content);
    const crc = crc32(data);
    const common: [number, number][] = [
      [2, UTF8_FLAG],
      [2, 0], // method: stored
      [2, DOS_TIME],
      [2, DOS_DATE],
      [4, crc],
      [4, data.length],
      [4, data.length],
      [2, name.length],
      [2, 0], // extra length
    ];
    const local = concat([fields([4, 0x04034b50], [2, 20], ...common), name, data]);
    centrals.push(
      concat([
        fields(
          [4, 0x02014b50],
          [2, 20],
          [2, 20],
          ...common,
          [2, 0], // comment length
          [2, 0], // disk number
          [2, 0], // internal attributes
          [4, 0], // external attributes
          [4, offset],
        ),
        name,
      ]),
    );
    locals.push(local);
    offset += local.length;
  }
  const central = concat(centrals);
  const end = fields(
    [4, 0x06054b50],
    [2, 0],
    [2, 0],
    [2, files.length],
    [2, files.length],
    [4, central.length],
    [4, offset],
    [2, 0],
  );
  return concat([...locals, central, end]);
}
