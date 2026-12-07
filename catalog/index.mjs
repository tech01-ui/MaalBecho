// Maalbecho Digital Catalog service. Run behind nginx: node catalog/index.mjs (see deploy/SETUP.md, "Digital Catalog").
import { createApp, startBackground } from './app.mjs';
import { PORT, HOST, DATA_DIR } from './config.mjs';

startBackground();
createApp().listen(PORT, HOST, () => console.log(`Catalog service on http://${HOST}:${PORT}  (data: ${DATA_DIR})`));
