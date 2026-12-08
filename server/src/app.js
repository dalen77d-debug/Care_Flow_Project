const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimiter');
const { configuredOrigins, isAllowedOrigin, protectCookieMutations } = require('./middleware/security');

const app = express();
// Set TRUST_PROXY=1 when running behind one trusted reverse proxy (for example Nginx).
// Set TRUST_PROXY=0 when the Node process is directly exposed.
const trustProxy = process.env.TRUST_PROXY;
app.set('trust proxy', trustProxy === undefined ? 1 : trustProxy === 'true' ? 1 : trustProxy === 'false' ? false : Number(trustProxy));

app.disable('x-powered-by');
app.use(helmet());
const allowedOrigins = configuredOrigins();
app.use(cors({
  origin: (origin, callback) => callback(null, isAllowedOrigin(origin, allowedOrigins)),
  credentials: true,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(protectCookieMutations);
app.use(mongoSanitize());
if (process.env.NODE_ENV !== 'test') app.use(morgan('combined'));

app.get('/api/health', (_req, res) =>
  res.json({ success: true, status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' })
);
app.use('/api', apiLimiter, require('./routes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
