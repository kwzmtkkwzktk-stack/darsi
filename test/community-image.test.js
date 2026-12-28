'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { prepareImage } = require('../community-image');

test('photos are oriented and bounded, with a lighter preview and no original metadata', async () => {
  const image = sharp({ create: { width: 2690, height: 1345, channels: 3, background: '#277893' } });
  const buffer = await image.jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const output = await prepareImage({ buffer, mimetype: 'image/jpeg', size: buffer.length });
  assert.deepEqual([output.width, output.height], [1024, 2048]);
  for (const [data, height] of [
    [output.full, 2048],
    [output.thumb, 760],
  ]) {
    const m = await sharp(data).metadata();
    assert.equal(m.height, height);
    assert.equal(m.width, height / 2);
    assert.equal(m.format, 'webp');
    assert.equal(m.exif, undefined);
  }
});
test('a small photo needs no extra thumbnail, text posts need no photo', async () => {
  assert.equal(await prepareImage(null), null);
  for (const format of ['png', 'webp']) {
    const buffer = await sharp({ create: { width: 112, height: 83, channels: 4, background: '#7fd' } })
      [format]()
      .toBuffer();
    const out = await prepareImage({ buffer, mimetype: 'image/' + format, size: buffer.length });
    assert.equal(out.width, 112);
    assert.equal(out.height, 83);
    assert.equal(out.thumb, null);
  }
});
test('unreadable photos and files larger than 12 MiB get a clear error', async () => {
  await assert.rejects(() => prepareImage({ size: 12 * 1024 * 1024 + 1 }), { clientStatus: 413 });
  await assert.rejects(() => prepareImage({ buffer: Buffer.from('empty'), size: 5, mimetype: 'image/png' }), {
    clientStatus: 422,
  });
});
