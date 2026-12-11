const crypto = require('crypto');
const cloudinary = require('cloudinary').v2;
const { Readable } = require('stream');
const AppError = require('../utils/AppError');

const publicIdPrefixFor = (userId) => `careflow/avatars/${userId}/`;
const legacyPublicIdFor = (userId) => `careflow/avatars/${userId}`;
const publicIdFor = (userId) => `${publicIdPrefixFor(userId)}${crypto.randomUUID()}`;
const isPublicIdFor = (userId, publicId) => (
  publicId === legacyPublicIdFor(userId) ||
  (typeof publicId === 'string' &&
    publicId.startsWith(publicIdPrefixFor(userId)) &&
    /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(publicId.slice(publicIdPrefixFor(userId).length)))
);

function configure() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  const missing = [
    !CLOUDINARY_CLOUD_NAME && 'CLOUDINARY_CLOUD_NAME',
    !CLOUDINARY_API_KEY && 'CLOUDINARY_API_KEY',
    !CLOUDINARY_API_SECRET && 'CLOUDINARY_API_SECRET',
  ].filter(Boolean);
  if (missing.length) {
    throw new AppError(`Profile image storage is not configured. Set these variables in server/.env or your hosting environment, then restart the API: ${missing.join(', ')}`, 503);
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
}

exports.publicIdFor = publicIdFor;
exports.isPublicIdFor = isPublicIdFor;

exports.uploadAvatar = async (buffer, userId) => {
  configure();
  const publicId = publicIdFor(userId);
  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream({
      resource_type: 'image',
      public_id: publicId,
      overwrite: true,
      invalidate: true,
      format: 'webp',
    }, (error, result) => {
      if (error) return reject(error);
      if (!result?.secure_url || result.public_id !== publicId) {
        return reject(new Error('Cloud image storage returned an unexpected result'));
      }
      resolve(result);
    });
    Readable.from([buffer]).pipe(upload);
  });
};

exports.deleteAvatar = async (publicId) => {
  configure();
  return cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
};
