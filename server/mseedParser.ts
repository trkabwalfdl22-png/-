export interface ParsedMiniSeedTrace {
  network: string;
  station: string;
  location: string;
  channel: string;
  startTimeIso: string;
  sampleRateHz: number;
  encodingCode: number;
  encodingName: string;
  samples: number[];
}

function bcdToInt(byte: number): number {
  return ((byte >> 4) & 0x0f) * 10 + (byte & 0x0f);
}

function parseBtime(buf: Buffer, offset: number, littleEndian: boolean): Date {
  const year = littleEndian ? buf.readUInt16LE(offset) : buf.readUInt16BE(offset);
  const doy = littleEndian ? buf.readUInt16LE(offset + 2) : buf.readUInt16BE(offset + 2);
  const hours = buf[offset + 4];
  const minutes = buf[offset + 5];
  const seconds = buf[offset + 6];
  const tenthsMs = littleEndian ? buf.readUInt16LE(offset + 8) : buf.readUInt16BE(offset + 8);

  const date = new Date(Date.UTC(year, 0, 1, hours, minutes, seconds, Math.floor(tenthsMs / 10)));
  date.setUTCDate(date.getUTCDate() + (doy - 1));
  return date;
}

function signExtend(val: number, bits: number): number {
  const shift = 32 - bits;
  return (val << shift) >> shift;
}

function decodeSteim1(
  buf: Buffer,
  dataOffset: number,
  recordLen: number,
  numSamples: number,
  littleEndian: boolean
): number[] {
  const samples: number[] = [];
  let x0 = 0;
  let firstFrame = true;

  for (let frameOff = dataOffset; frameOff + 64 <= recordLen && samples.length < numSamples; frameOff += 64) {
    const nibbles = littleEndian ? buf.readUInt32LE(frameOff) : buf.readUInt32BE(frameOff);

    for (let w = 1; w < 16 && samples.length < numSamples; w++) {
      const code = (nibbles >>> ((15 - w) * 2)) & 0x03;
      const wordOff = frameOff + w * 4;

      if (firstFrame && w === 1) {
        x0 = littleEndian ? buf.readInt32LE(wordOff) : buf.readInt32BE(wordOff);
        continue;
      }
      if (firstFrame && w === 2) {
        // xn reverse integration constant
        continue;
      }
      if (code === 0) continue;

      if (code === 1) {
        for (let b = 0; b < 4 && samples.length < numSamples; b++) {
          const diff = buf.readInt8(wordOff + b);
          if (samples.length === 0) {
            samples.push(x0);
          } else {
            samples.push(samples[samples.length - 1] + diff);
          }
        }
      } else if (code === 2) {
        for (let h = 0; h < 2 && samples.length < numSamples; h++) {
          const diff = littleEndian ? buf.readInt16LE(wordOff + h * 2) : buf.readInt16BE(wordOff + h * 2);
          if (samples.length === 0) {
            samples.push(x0);
          } else {
            samples.push(samples[samples.length - 1] + diff);
          }
        }
      } else if (code === 3) {
        const diff = littleEndian ? buf.readInt32LE(wordOff) : buf.readInt32BE(wordOff);
        if (samples.length === 0) {
          samples.push(x0);
        } else {
          samples.push(samples[samples.length - 1] + diff);
        }
      }
    }
    firstFrame = false;
  }
  return samples;
}

function decodeSteim2(
  buf: Buffer,
  dataOffset: number,
  recordLen: number,
  numSamples: number,
  littleEndian: boolean
): number[] {
  const samples: number[] = [];
  let x0 = 0;
  let firstFrame = true;

  const pushDiff = (diff: number) => {
    if (samples.length >= numSamples) return;
    if (samples.length === 0) {
      samples.push(x0);
    } else {
      samples.push(samples[samples.length - 1] + diff);
    }
  };

  for (let frameOff = dataOffset; frameOff + 64 <= recordLen && samples.length < numSamples; frameOff += 64) {
    const nibbles = littleEndian ? buf.readUInt32LE(frameOff) : buf.readUInt32BE(frameOff);

    for (let w = 1; w < 16 && samples.length < numSamples; w++) {
      const code = (nibbles >>> ((15 - w) * 2)) & 0x03;
      const wordOff = frameOff + w * 4;

      if (firstFrame && w === 1) {
        x0 = littleEndian ? buf.readInt32LE(wordOff) : buf.readInt32BE(wordOff);
        continue;
      }
      if (firstFrame && w === 2) {
        continue;
      }
      if (code === 0) continue;

      if (code === 1) {
        for (let b = 0; b < 4 && samples.length < numSamples; b++) {
          pushDiff(buf.readInt8(wordOff + b));
        }
      } else {
        const word = littleEndian ? buf.readUInt32LE(wordOff) : buf.readUInt32BE(wordOff);
        const dnib = (word >>> 30) & 0x03;

        if (code === 2) {
          if (dnib === 1) {
            pushDiff(signExtend(word & 0x3fffffff, 30));
          } else if (dnib === 2) {
            for (let i = 1; i >= 0; i--) {
              pushDiff(signExtend((word >>> (i * 15)) & 0x7fff, 15));
            }
          } else if (dnib === 3) {
            for (let i = 2; i >= 0; i--) {
              pushDiff(signExtend((word >>> (i * 10)) & 0x3ff, 10));
            }
          }
        } else if (code === 3) {
          if (dnib === 0) {
            for (let i = 4; i >= 0; i--) {
              pushDiff(signExtend((word >>> (i * 6)) & 0x3f, 6));
            }
          } else if (dnib === 1) {
            for (let i = 5; i >= 0; i--) {
              pushDiff(signExtend((word >>> (i * 5)) & 0x1f, 5));
            }
          } else if (dnib === 2) {
            for (let i = 6; i >= 0; i--) {
              pushDiff(signExtend((word >>> (i * 4)) & 0x0f, 4));
            }
          }
        }
      }
    }
    firstFrame = false;
  }

  return samples;
}

const ENCODING_NAMES: Record<number, string> = {
  1: 'INT16',
  3: 'INT32',
  4: 'FLOAT32',
  5: 'FLOAT64',
  10: 'STEIM-1',
  11: 'STEIM-2',
};

export function parseMiniSeedBuffer(buffer: Buffer): ParsedMiniSeedTrace | null {
  if (!buffer || buffer.length < 64) return null;

  let offset = 0;
  let allSamples: number[] = [];
  let meta: Omit<ParsedMiniSeedTrace, 'samples'> | null = null;

  while (offset + 64 <= buffer.length) {
    const seqStr = buffer.subarray(offset, offset + 6).toString('ascii');
    if (!/^\d{6}$/.test(seqStr)) {
      break;
    }

    const station = buffer.subarray(offset + 8, offset + 13).toString('ascii').trim();
    const location = buffer.subarray(offset + 13, offset + 15).toString('ascii').trim();
    const channel = buffer.subarray(offset + 15, offset + 18).toString('ascii').trim();
    const network = buffer.subarray(offset + 18, offset + 20).toString('ascii').trim();

    // Detect endianness via year sanity check
    const yearBE = buffer.readUInt16BE(offset + 20);
    const yearLE = buffer.readUInt16LE(offset + 20);
    const littleEndian = !(yearBE >= 1950 && yearBE <= 2100) && (yearLE >= 1950 && yearLE <= 2100);

    const startTime = parseBtime(buffer, offset + 20, littleEndian);
    const numSamples = littleEndian ? buffer.readUInt16LE(offset + 30) : buffer.readUInt16BE(offset + 30);
    const srFactor = littleEndian ? buffer.readInt16LE(offset + 32) : buffer.readInt16BE(offset + 32);
    const srMult = littleEndian ? buffer.readInt16LE(offset + 34) : buffer.readInt16BE(offset + 34);

    let sampleRateHz = 1;
    if (srFactor > 0 && srMult > 0) sampleRateHz = srFactor * srMult;
    else if (srFactor > 0 && srMult < 0) sampleRateHz = -srFactor / srMult;
    else if (srFactor < 0 && srMult > 0) sampleRateHz = -srMult / srFactor;
    else if (srFactor < 0 && srMult < 0) sampleRateHz = 1 / (srFactor * srMult);

    const numBlockettes = buffer[offset + 39];
    const dataOffset = littleEndian ? buffer.readUInt16LE(offset + 44) : buffer.readUInt16BE(offset + 44);
    let blocketteOffset = littleEndian ? buffer.readUInt16LE(offset + 46) : buffer.readUInt16BE(offset + 46);

    let encodingCode = 11;
    let recordLen = 512;

    for (let i = 0; i < numBlockettes && blocketteOffset > 0 && offset + blocketteOffset + 8 <= buffer.length; i++) {
      const bType = littleEndian
        ? buffer.readUInt16LE(offset + blocketteOffset)
        : buffer.readUInt16BE(offset + blocketteOffset);
      const nextB = littleEndian
        ? buffer.readUInt16LE(offset + blocketteOffset + 2)
        : buffer.readUInt16BE(offset + blocketteOffset + 2);

      if (bType === 1000) {
        encodingCode = buffer[offset + blocketteOffset + 4];
        const recExp = buffer[offset + blocketteOffset + 6];
        if (recExp >= 8 && recExp <= 16) {
          recordLen = 1 << recExp;
        }
      }
      blocketteOffset = nextB;
    }

    if (offset + recordLen > buffer.length) {
      recordLen = buffer.length - offset;
    }

    const recSlice = buffer.subarray(offset, offset + recordLen);
    let decoded: number[] = [];

    if (encodingCode === 10) {
      decoded = decodeSteim1(recSlice, dataOffset, recordLen, numSamples, littleEndian);
    } else if (encodingCode === 11) {
      decoded = decodeSteim2(recSlice, dataOffset, recordLen, numSamples, littleEndian);
    } else if (encodingCode === 3) {
      for (let p = dataOffset; p + 4 <= recordLen && decoded.length < numSamples; p += 4) {
        decoded.push(littleEndian ? recSlice.readInt32LE(p) : recSlice.readInt32BE(p));
      }
    } else if (encodingCode === 1) {
      for (let p = dataOffset; p + 2 <= recordLen && decoded.length < numSamples; p += 2) {
        decoded.push(littleEndian ? recSlice.readInt16LE(p) : recSlice.readInt16BE(p));
      }
    } else if (encodingCode === 4) {
      for (let p = dataOffset; p + 4 <= recordLen && decoded.length < numSamples; p += 4) {
        decoded.push(littleEndian ? recSlice.readFloatLE(p) : recSlice.readFloatBE(p));
      }
    } else if (encodingCode === 5) {
      for (let p = dataOffset; p + 8 <= recordLen && decoded.length < numSamples; p += 8) {
        decoded.push(littleEndian ? recSlice.readDoubleLE(p) : recSlice.readDoubleBE(p));
      }
    }

    if (!meta) {
      meta = {
        network,
        station,
        location: location || '--',
        channel,
        startTimeIso: startTime.toISOString(),
        sampleRateHz,
        encodingCode,
        encodingName: ENCODING_NAMES[encodingCode] || `CODE_${encodingCode}`,
      };
    }

    if (decoded.length > 0) {
      allSamples = allSamples.concat(decoded);
    }

    offset += recordLen;
  }

  if (!meta || allSamples.length === 0) return null;

  return {
    ...meta,
    samples: allSamples,
  };
}
