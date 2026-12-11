require('dotenv').config();
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const connectDB = require('./config/db');

const required = ['MONGO_URI', 'JWT_SECRET'];
for (const k of required) if (!process.env[k]) { console.error(`Missing env var ${k}`); process.exit(1); }
if (process.env.JWT_SECRET.length < 32) { console.error('JWT_SECRET must be at least 32 characters'); process.exit(1); }

const app = require('./app');
const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => app.listen(PORT, () => console.log(`CareFlow API running on port ${PORT}`)))
  .catch((err) => { console.error('Startup failed:', err.message); process.exit(1); });
