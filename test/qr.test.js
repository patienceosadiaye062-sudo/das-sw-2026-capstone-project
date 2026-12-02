import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQrMatrix, renderQrCode } from '../public/js/qr.js';

test('QR encoder creates square matrices with finder patterns and supports ticket tokens', () => {
  const short = encodeQrMatrix('HELLO');
  const ticketToken = encodeQrMatrix(`${'a'.repeat(60)}.${'b'.repeat(43)}`);

  assert.equal(short.length, 21);
  assert.ok(short.every((row) => row.length === short.length));
  assert.ok(ticketToken.length >= 21 && ticketToken.length <= 57);
  assert.deepEqual(short.slice(0, 7).map((row) => row.slice(0, 7)), [
    [true, true, true, true, true, true, true],
    [true, false, false, false, false, false, true],
    [true, false, true, true, true, false, true],
    [true, false, true, true, true, false, true],
    [true, false, true, true, true, false, true],
    [true, false, false, false, false, false, true],
    [true, true, true, true, true, true, true],
  ]);
});

test('QR encoder rejects empty or oversized content', () => {
  assert.throws(() => encodeQrMatrix(''), { name: 'TypeError' });
  assert.throws(() => encodeQrMatrix('x'.repeat(300)), { name: 'RangeError' });
});

test('QR canvas renderer paints the encoded matrix with a quiet zone', () => {
  const rectangles = [];
  const canvas = {
    getContext: () => ({
      fillStyle: '',
      fillRect: (...args) => rectangles.push(args),
    }),
  };

  renderQrCode(canvas, 'demo-ticket', { size: 180, margin: 4 });

  assert.equal(canvas.width, 180);
  assert.equal(canvas.height, 180);
  assert.deepEqual(rectangles[0], [0, 0, 180, 180]);
  assert.ok(rectangles.length > 100);
});
