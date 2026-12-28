'use strict';
const multer = require('multer');
const sharp = require('sharp');

const maxBytes = 12 * 1024 * 1024;
const mimeTypes = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const invalid = (message, clientStatus = 400) => Object.assign(new Error(message), { clientStatus });
const unsupported = () => invalid('اختر صورة ثابتة من نوع JPG أو PNG أو WebP.', 415);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: maxBytes + 1, fields: 7, fieldSize: 6500, parts: 10, fieldNameSize: 48 },
  fileFilter(req, file, done) {
    if (Object.values(mimeTypes).includes(file.mimetype)) done(null, true);
    else done(unsupported());
  },
}).single('image');

// Parse only after authentication. Text-only posts still use the JSON endpoint.
async function readUpload(req, res) {
  if (!req.is('multipart/form-data')) return;
  await new Promise((resolve, reject) => {
    upload(req, res, (err) => {
      if (err?.clientStatus) return reject(err);
      if (err?.code === 'LIMIT_FILE_SIZE' || req.file?.size > maxBytes)
        return reject(invalid('حجم الصورة يتجاوز 12 ميغابايت.', 413));
      if (err) return reject(invalid('تعذّر استلام المرفق. اختر صورة واحدة وأعد المحاولة.'));
      resolve();
    });
  });
}

// Decode and re-encode both sizes without retaining EXIF, filenames or original bytes.
async function prepareImage(file) {
  if (!file) return null;
  if (file.size > maxBytes) throw invalid('حجم الصورة يتجاوز 12 ميغابايت.', 413);
  try {
    const input = sharp(file.buffer, { limitInputPixels: 48000000, failOn: 'warning' });
    const meta = await input.metadata();
    if (mimeTypes[meta.format] !== file.mimetype || meta.pages > 1) throw unsupported();
    const full = await input
      .rotate()
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 87, effort: 3 })
      .toBuffer({ resolveWithObject: true });
    if (full.data.length > 3 * 1024 * 1024) throw invalid('تعذّر ضغط الصورة. اختر صورة أصغر.', 413);
    const { width, height } = full.info;
    const thumb =
      Math.max(width, height) > 760
        ? await sharp(full.data)
            .resize({ width: 760, height: 760, fit: 'inside' })
            .webp({ quality: 80, effort: 3 })
            .toBuffer()
        : null;
    return { width, height, full: full.data, thumb };
  } catch (err) {
    if (err.clientStatus) throw err;
    throw invalid('تعذّر قراءة الصورة. جرّب صورة أخرى بأبعاد أصغر.', 422);
  }
}
module.exports = { readUpload, prepareImage };
