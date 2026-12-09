/**
 * Pull the first HDR/EXR out of a ZIP buffer (Node zlib only — no npm zip dep).
 * Supports stored (0) and deflate (8) entries.
 */
import zlib from 'node:zlib';

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

function findEocd(buf) {
  // EOCD is at least 22 bytes; comment may trail it.
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIG) return i;
  }
  return -1;
}

function listCentralDirectory(buf) {
  const eocd = findEocd(buf);
  if (eocd < 0) {
    const err = new Error('Not a ZIP archive (missing EOCD)');
    err.code = 'BAD_ZIP';
    throw err;
  }
  const total = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let i = 0; i < total; i += 1) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== CD_SIG) {
      const err = new Error('Corrupt ZIP central directory');
      err.code = 'BAD_ZIP';
      throw err;
    }
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const uncompSize = buf.readUInt32LE(off + 24);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.subarray(off + 46, off + 46 + nameLen).toString('utf8');
    entries.push({ name, method, compSize, uncompSize, localOff });
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function readLocalPayload(buf, entry) {
  const off = entry.localOff;
  if (off + 30 > buf.length || buf.readUInt32LE(off) !== LOCAL_SIG) {
    const err = new Error(`Corrupt ZIP local header for ${entry.name}`);
    err.code = 'BAD_ZIP';
    throw err;
  }
  const nameLen = buf.readUInt16LE(off + 26);
  const extraLen = buf.readUInt16LE(off + 28);
  const dataStart = off + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compSize;
  if (dataEnd > buf.length) {
    const err = new Error(`Truncated ZIP entry ${entry.name}`);
    err.code = 'BAD_ZIP';
    throw err;
  }
  const compressed = buf.subarray(dataStart, dataEnd);
  if (entry.method === 0) return Buffer.from(compressed);
  if (entry.method === 8) {
    return zlib.inflateRawSync(compressed);
  }
  const err = new Error(`Unsupported ZIP compression method ${entry.method} for ${entry.name}`);
  err.code = 'BAD_ZIP';
  throw err;
}

function scoreHdrName(name) {
  const lower = name.toLowerCase().replace(/\\/g, '/');
  const base = lower.split('/').pop() || lower;
  if (!/\.(hdr|exr)$/i.test(base)) return -1;
  if (/_hdr\.(hdr|exr)$/i.test(base)) return 3;
  if (/\.hdr$/i.test(base)) return 2;
  if (/\.exr$/i.test(base)) return 1;
  return 0;
}

/**
 * @param {Buffer} zipBuffer
 * @returns {{ buffer: Buffer, fileName: string }}
 */
export function extractHdrFromZip(zipBuffer) {
  if (!Buffer.isBuffer(zipBuffer)) {
    const err = new Error('ZIP extract requires a Buffer');
    err.code = 'BAD_ZIP';
    throw err;
  }
  const entries = listCentralDirectory(zipBuffer);
  let best = null;
  let bestScore = -1;
  for (const entry of entries) {
    const score = scoreHdrName(entry.name);
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  if (!best || bestScore < 0) {
    const err = new Error('ZIP has no .hdr or .exr environment map');
    err.code = 'NO_HDR';
    throw err;
  }
  const buffer = readLocalPayload(zipBuffer, best);
  const fileName = best.name.replace(/\\/g, '/').split('/').pop();
  return { buffer, fileName };
}
