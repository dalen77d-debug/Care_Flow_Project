const { uploadAvatar } = require('../src/services/profileImageStorage');

test('reports the exact missing Cloudinary environment variables without attempting an upload', async () => {
  const keys = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
  const previous = keys.map((key) => process.env[key]);
  keys.forEach((key) => { delete process.env[key]; });

  try {
    await expect(uploadAvatar(Buffer.from('image'), 'account-id')).rejects.toMatchObject({
      statusCode: 503,
      message: expect.stringContaining(keys.join(', ')),
    });
  } finally {
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
  }
});
