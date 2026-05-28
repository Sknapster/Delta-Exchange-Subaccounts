require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const accountRoutes = require('./routes/accounts');
const dashboardRoutes = require('./routes/dashboard');
const positionRoutes = require('./routes/positions');
const orderRoutes = require('./routes/orders');
const trailingRoutes = require('./routes/trailing');
const productRoutes = require('./routes/products');
const historyRoutes = require('./routes/history');
const deviceRoutes = require('./routes/devices');
const leverageRoutes = require('./routes/leverage');
const candleRoutes = require('./routes/candles');

const fillDetector = require('./services/fillDetector');
const userStream = require('./services/deltaUserStream');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/api/auth', authRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/positions', positionRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/trailing', trailingRoutes);
app.use('/api/products', productRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/leverage', leverageRoutes);
app.use('/api/candles', candleRoutes);

// Generic error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal error' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Delta Tracker backend listening on :${port}`);
  userStream.start();
  fillDetector.start();
});
