const BLOCKS_LOW = [
  null,
  [{ count: 1, total: 26, data: 19 }],
  [{ count: 1, total: 44, data: 34 }],
  [{ count: 1, total: 70, data: 55 }],
  [{ count: 1, total: 100, data: 80 }],
  [{ count: 1, total: 134, data: 108 }],
  [{ count: 2, total: 86, data: 68 }],
  [{ count: 2, total: 98, data: 78 }],
  [{ count: 2, total: 121, data: 97 }],
  [{ count: 2, total: 146, data: 116 }],
  [
    { count: 2, total: 86, data: 68 },
    { count: 2, total: 87, data: 69 },
  ],
];

const ALIGNMENT_POSITIONS = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

function appendBits(bits, value, length) {
  for (let index = length - 1; index >= 0; index -= 1) {
    bits.push((value >>> index) & 1);
  }
}

function multiply(a, b) {
  let product = 0;
  for (let index = 7; index >= 0; index -= 1) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    product ^= ((b >>> index) & 1) * a;
  }
  return product;
}

function errorCorrectionDivisor(degree) {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let index = 0; index < degree; index += 1) {
    for (let position = 0; position < degree; position += 1) {
      result[position] = multiply(result[position], root);
    }
    for (let position = 0; position < degree - 1; position += 1) {
      result[position] ^= result[position + 1];
    }
    root = multiply(root, 2);
  }
  return result;
}

function errorCorrection(data, divisor) {
  const result = new Uint8Array(divisor.length);
  for (const byte of data) {
    const factor = byte ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let index = 0; index < result.length; index += 1) {
      result[index] ^= multiply(divisor[index], factor);
    }
  }
  return result;
}

function makeCodewords(bytes, version) {
  const blocks = BLOCKS_LOW[version].flatMap((group) => (
    Array.from({ length: group.count }, () => ({
      total: group.total,
      data: group.data,
    }))
  ));
  const dataCapacity = blocks.reduce((sum, block) => sum + block.data, 0);
  const bits = [];
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) appendBits(bits, byte, 8);

  const capacityBits = dataCapacity * 8;
  appendBits(bits, 0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = [];
  for (let index = 0; index < bits.length; index += 8) {
    let value = 0;
    for (let offset = 0; offset < 8; offset += 1) {
      value = (value << 1) | bits[index + offset];
    }
    dataCodewords.push(value);
  }
  for (let pad = 0xec; dataCodewords.length < dataCapacity; pad ^= 0xec ^ 0x11) {
    dataCodewords.push(pad);
  }

  const dataBlocks = [];
  const errorBlocks = [];
  let offset = 0;
  for (const block of blocks) {
    const data = dataCodewords.slice(offset, offset + block.data);
    offset += block.data;
    dataBlocks.push(data);
    errorBlocks.push(errorCorrection(
      data,
      errorCorrectionDivisor(block.total - block.data),
    ));
  }

  const result = [];
  const maxDataLength = Math.max(...dataBlocks.map((block) => block.length));
  const maxErrorLength = Math.max(...errorBlocks.map((block) => block.length));
  for (let index = 0; index < maxDataLength; index += 1) {
    for (const block of dataBlocks) {
      if (index < block.length) result.push(block[index]);
    }
  }
  for (let index = 0; index < maxErrorLength; index += 1) {
    for (const block of errorBlocks) {
      if (index < block.length) result.push(block[index]);
    }
  }
  return result;
}

function setFunction(matrix, functions, x, y, value) {
  matrix[y][x] = value;
  functions[y][x] = true;
}

function drawFinder(matrix, functions, centerX, centerY) {
  const size = matrix.length;
  for (let dy = -1; dy <= 7; dy += 1) {
    for (let dx = -1; dx <= 7; dx += 1) {
      const x = centerX + dx - 3;
      const y = centerY + dy - 3;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const inFinder = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
      const dark = inFinder && (
        dx === 0 || dx === 6 || dy === 0 || dy === 6 ||
        (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)
      );
      setFunction(matrix, functions, x, y, dark);
    }
  }
}

function drawAlignment(matrix, functions, centerX, centerY) {
  if (functions[centerY][centerX]) return;
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      setFunction(matrix, functions, centerX + dx, centerY + dy, distance !== 1);
    }
  }
}

function bchRemainder(value, polynomial, shift) {
  let remainder = value << shift;
  const degree = 31 - Math.clz32(polynomial);
  while (31 - Math.clz32(remainder) >= degree) {
    remainder ^= polynomial << (31 - Math.clz32(remainder) - degree);
  }
  return remainder;
}

function drawFormatBits(matrix, functions, mask) {
  const size = matrix.length;
  const data = (0b01 << 3) | mask;
  const bits = ((data << 10) | bchRemainder(data, 0x537, 10)) ^ 0x5412;
  const bit = (index) => ((bits >>> index) & 1) !== 0;
  for (let index = 0; index <= 5; index += 1) {
    setFunction(matrix, functions, 8, index, bit(index));
  }
  setFunction(matrix, functions, 8, 7, bit(6));
  setFunction(matrix, functions, 8, 8, bit(7));
  setFunction(matrix, functions, 7, 8, bit(8));
  for (let index = 9; index < 15; index += 1) {
    setFunction(matrix, functions, 14 - index, 8, bit(index));
  }
  for (let index = 0; index < 8; index += 1) {
    setFunction(matrix, functions, size - 1 - index, 8, bit(index));
  }
  for (let index = 8; index < 15; index += 1) {
    setFunction(matrix, functions, 8, size - 15 + index, bit(index));
  }
  setFunction(matrix, functions, 8, size - 8, true);
}

function drawFunctionPatterns(version) {
  const size = 17 + version * 4;
  const matrix = Array.from({ length: size }, () => Array(size).fill(false));
  const functions = Array.from({ length: size }, () => Array(size).fill(false));
  drawFinder(matrix, functions, 3, 3);
  drawFinder(matrix, functions, size - 4, 3);
  drawFinder(matrix, functions, 3, size - 4);

  for (let index = 0; index < size; index += 1) {
    if (!functions[6][index]) setFunction(matrix, functions, index, 6, index % 2 === 0);
    if (!functions[index][6]) setFunction(matrix, functions, 6, index, index % 2 === 0);
  }

  const positions = ALIGNMENT_POSITIONS[version];
  for (const y of positions) {
    for (const x of positions) drawAlignment(matrix, functions, x, y);
  }

  drawFormatBits(matrix, functions, 0);
  if (version >= 7) {
    const bits = (version << 12) | bchRemainder(version, 0x1f25, 12);
    for (let index = 0; index < 18; index += 1) {
      const dark = ((bits >>> index) & 1) !== 0;
      const a = size - 11 + (index % 3);
      const b = Math.floor(index / 3);
      setFunction(matrix, functions, a, b, dark);
      setFunction(matrix, functions, b, a, dark);
    }
  }
  return { matrix, functions };
}

function maskBit(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5: return (x * y) % 2 + (x * y) % 3 === 0;
    case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0;
    case 7: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
    default: throw new RangeError('QR mask must be between 0 and 7.');
  }
}

function placeData(matrix, functions, codewords) {
  const size = matrix.length;
  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      const y = upward ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (functions[y][x]) continue;
        const byte = codewords[bitIndex >>> 3] ?? 0;
        matrix[y][x] = bitIndex < codewords.length * 8
          ? ((byte >>> (7 - (bitIndex & 7))) & 1) !== 0
          : false;
        bitIndex += 1;
      }
    }
    upward = !upward;
  }
}

function applyMask(matrix, functions, mask) {
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix.length; x += 1) {
      if (!functions[y][x] && maskBit(mask, x, y)) matrix[y][x] = !matrix[y][x];
    }
  }
}

function linePenalty(line) {
  let score = 0;
  let runColor = line[0];
  let runLength = 1;
  for (let index = 1; index < line.length; index += 1) {
    if (line[index] === runColor) {
      runLength += 1;
    } else {
      if (runLength >= 5) score += 3 + runLength - 5;
      runColor = line[index];
      runLength = 1;
    }
  }
  if (runLength >= 5) score += 3 + runLength - 5;

  const patterns = [
    [true, false, true, true, true, false, true, false, false, false, false],
    [false, false, false, false, true, false, true, true, true, false, true],
  ];
  for (let index = 0; index <= line.length - 11; index += 1) {
    if (patterns.some((pattern) => pattern.every((bit, offset) => bit === line[index + offset]))) {
      score += 40;
    }
  }
  return score;
}

function penaltyScore(matrix) {
  const size = matrix.length;
  let score = 0;
  for (let y = 0; y < size; y += 1) {
    score += linePenalty(matrix[y]);
    score += linePenalty(matrix.map((row) => row[y]));
  }
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const color = matrix[y][x];
      if (
        matrix[y][x + 1] === color &&
        matrix[y + 1][x] === color &&
        matrix[y + 1][x + 1] === color
      ) score += 3;
    }
  }
  const darkCount = matrix.reduce((sum, row) => (
    sum + row.reduce((rowSum, module) => rowSum + Number(module), 0)
  ), 0);
  score += Math.floor(Math.abs((darkCount * 100) / (size * size) - 50) / 5) * 10;
  return score;
}

function chooseVersion(byteLength) {
  for (let version = 1; version <= 10; version += 1) {
    const dataCapacity = BLOCKS_LOW[version].reduce(
      (sum, group) => sum + group.count * group.data,
      0,
    );
    const lengthBits = version < 10 ? 8 : 16;
    if (byteLength < 2 ** lengthBits && 4 + lengthBits + byteLength * 8 <= dataCapacity * 8) {
      return version;
    }
  }
  throw new RangeError('Text is too long for this QR encoder (maximum QR version is 10-L).');
}

export function encodeQrMatrix(text) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new TypeError('QR content must be a non-empty string.');
  }
  const bytes = new TextEncoder().encode(text);
  const version = chooseVersion(bytes.length);
  const codewords = makeCodewords(bytes, version);
  const { matrix: baseMatrix, functions: baseFunctions } = drawFunctionPatterns(version);
  placeData(baseMatrix, baseFunctions, codewords);

  let bestMatrix;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask += 1) {
    const matrix = baseMatrix.map((row) => [...row]);
    const functions = baseFunctions.map((row) => [...row]);
    applyMask(matrix, functions, mask);
    drawFormatBits(matrix, functions, mask);
    const score = penaltyScore(matrix);
    if (score < bestScore) {
      bestScore = score;
      bestMatrix = matrix;
    }
  }
  return bestMatrix;
}

export function renderQrCode(canvas, text, {
  size = 240,
  margin = 4,
  darkColor = '#111111',
  lightColor = '#ffffff',
} = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new TypeError('A canvas element is required.');
  }
  if (!Number.isInteger(size) || size < 64) {
    throw new RangeError('QR canvas size must be an integer of at least 64 pixels.');
  }
  if (!Number.isInteger(margin) || margin < 0 || margin > 16) {
    throw new RangeError('QR margin must be an integer from 0 to 16 modules.');
  }
  const matrix = encodeQrMatrix(text);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas context is not available.');

  const moduleCount = matrix.length + margin * 2;
  canvas.width = size;
  canvas.height = size;
  context.fillStyle = lightColor;
  context.fillRect(0, 0, size, size);
  context.fillStyle = darkColor;
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix.length; x += 1) {
      if (!matrix[y][x]) continue;
      const left = Math.round(((x + margin) * size) / moduleCount);
      const top = Math.round(((y + margin) * size) / moduleCount);
      const right = Math.round(((x + margin + 1) * size) / moduleCount);
      const bottom = Math.round(((y + margin + 1) * size) / moduleCount);
      context.fillRect(left, top, right - left, bottom - top);
    }
  }
}

export const QRCode = Object.freeze({
  encode: encodeQrMatrix,
  toCanvas: renderQrCode,
});
