require('dotenv').config();
const app = require('./app');
const { startMetricsServer } = require('./metrics');

const PORT = process.env.PORT || 4000;
const METRICS_PORT = process.env.METRICS_PORT || 9100;

app.listen(PORT, () => {
  console.log(`SGVP API escuchando en http://localhost:${PORT}`);
});

startMetricsServer(Number(METRICS_PORT));
