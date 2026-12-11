const sharp = require('sharp');
const { User, Doctor } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { uploadAvatar, deleteAvatar, isPublicIdFor } = require('../services/profileImageStorage');

const MAX_PIXELS = 40_000_000;
const supportedFormats = new Set(['jpeg', 'png', 'webp']);

async function normalizeImage(buffer, declaredMimeType) {
  try {
    const image = sharp(buffer, { limitInputPixels: MAX_PIXELS, failOn: 'error' });
    const metadata = await image.metadata();
    if (!supportedFormats.has(metadata.format)) {
      throw new AppError('Choose a valid JPG, JPEG, PNG, or WEBP image', 400);
    }
    const actualMimeType = metadata.format === 'jpeg' ? 'image/jpeg' : `image/${metadata.format}`;
    if (actualMimeType !== declaredMimeType) {
      throw new AppError('The selected file type does not match its image content', 400);
    }
    return await image
      .rotate()
      .resize(512, 512, { fit: 'cover', position: 'attention' })
      .webp({ quality: 85 })
      .toBuffer();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('The selected file is not a valid image', 400);
  }
}

exports.upload = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Choose an image to upload', 400);

  const image = await normalizeImage(req.file.buffer, req.file.mimetype);
  const user = await User.findById(req.user._id).select('+profileImagePublicId');
  const previousPublicId = user.profileImagePublicId;
  if (previousPublicId && !isPublicIdFor(user._id, previousPublicId)) {
    throw new AppError('Stored profile image reference is invalid', 409);
  }

  const uploaded = await uploadAvatar(image, req.user._id);
  if (!isPublicIdFor(req.user._id, uploaded.public_id)) {
    throw new AppError('Image storage returned an unexpected result', 502);
  }

  user.profileImage = uploaded.secure_url;
  user.profileImagePublicId = uploaded.public_id;
  await user.save();
  if (user.role === 'doctor') {
    await Doctor.updateOne({ userId: user._id }, { $set: { profileImage: uploaded.secure_url } });
  }
  if (previousPublicId && previousPublicId !== uploaded.public_id) {
    const result = await deleteAvatar(previousPublicId);
    if (!['ok', 'not found'].includes(result.result)) {
      throw new AppError('Previous profile picture could not be removed from image storage', 502);
    }
  }

  res.json({ success: true, data: user });
});

exports.remove = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+profileImagePublicId');
  const previousImage = user.profileImage;
  if (!user.profileImagePublicId) {
    user.profileImage = null;
    await user.save();
    if (user.role === 'doctor' && previousImage) {
      await Doctor.updateOne({ userId: user._id, profileImage: previousImage }, { $set: { profileImage: null } });
    }
    return res.json({ success: true, data: user, message: 'Profile picture removed' });
  }

  const expectedPublicId = user.profileImagePublicId;
  if (!isPublicIdFor(user._id, expectedPublicId)) {
    throw new AppError('Stored profile image reference is invalid', 409);
  }

  const result = await deleteAvatar(expectedPublicId);
  if (!['ok', 'not found'].includes(result.result)) {
    throw new AppError('Profile picture could not be removed from image storage', 502);
  }

  user.profileImage = null;
  user.profileImagePublicId = null;
  await user.save();
  if (user.role === 'doctor' && previousImage) {
    await Doctor.updateOne({ userId: user._id, profileImage: previousImage }, { $set: { profileImage: null } });
  }
  res.json({ success: true, data: user, message: 'Profile picture removed' });
});
