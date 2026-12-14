import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { SeismicDataSourceManager } from './server/seismicDataSourceManager.ts';
import { buildEEWEngineState, estimateArrivalTravelTimes } from './server/pwaveEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AlertSubscription {
  id: string;
  endpoint?: string;
  provinceFa: string;
  minMagnitude: number;
  createdAt: string;
  browserPermission: string;
}

const subscriptions: AlertSubscription[] = [];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname === '/ws/telemetry') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  const manager = new SeismicDataSourceManager();

  const broadcastTelemetry = async (eventType: string) => {
    if (wss.clients.size === 0) return;
    try {
      const summary = await manager.getSummary();
      const payload = JSON.stringify({
        type: eventType,
        timestamp: new Date().toISOString(),
        summary,
        eew: buildEEWEngineState(summary.sources),
      });
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(payload);
        }
      }
    } catch {
      // Ignore broadcast errors
    }
  };

  wss.on('connection', async (ws) => {
    try {
      const summary = await manager.getSummary();
      ws.send(
        JSON.stringify({
          type: 'telemetry:init',
          timestamp: new Date().toISOString(),
          summary,
          eew: buildEEWEngineState(summary.sources),
        })
      );
    } catch {
      // Ignore initial send failure
    }
  });

  // Periodic real refresh every 2 minutes when clients are active
  setInterval(async () => {
    await manager.refreshAll();
    await broadcastTelemetry('telemetry:update');
  }, 120_000);

  // ---------------- REST API Routes ----------------

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'SEISMO IRAN Telemetry Gateway',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/dashboard', async (_req, res) => {
    try {
      const summary = await manager.getSummary();
      res.json({
        summary,
        eew: buildEEWEngineState(summary.sources),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Dashboard load error' });
    }
  });

  app.get('/api/sources', async (_req, res) => {
    await manager.ensureInitialized();
    res.json({ sources: manager.getSources() });
  });

  app.post('/api/sources/refresh', async (_req, res) => {
    await manager.refreshAll();
    const summary = await manager.getSummary();
    await broadcastTelemetry('telemetry:refresh');
    res.json({ summary, eew: buildEEWEngineState(summary.sources) });
  });

  app.get('/api/events', async (req, res) => {
    const windowParam = String(req.query.window || '24h');
    const validWindow = (['1h', '24h', '7d', '30d'].includes(windowParam)
      ? windowParam
      : '24h') as '1h' | '24h' | '7d' | '30d';
    const minMag = req.query.minMag ? Number(req.query.minMag) : undefined;
    const maxDepth = req.query.maxDepth ? Number(req.query.maxDepth) : undefined;
    const province = req.query.province ? String(req.query.province) : undefined;

    const result = await manager.queryEvents({
      window: validWindow,
      minMag: Number.isFinite(minMag) ? minMag : undefined,
      maxDepth: Number.isFinite(maxDepth) ? maxDepth : undefined,
      province,
    });
    res.json(result);
  });

  app.get('/api/stations', async (_req, res) => {
    try {
      const stations = await manager.getStations();
      res.json({ stations, count: stations.length });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Station discovery error' });
    }
  });

  app.get('/api/waveform', async (req, res) => {
    const network = String(req.query.network || 'II');
    const station = String(req.query.station || 'UOSS');
    const channel = String(req.query.channel || 'BHZ');
    const location = req.query.location !== undefined ? String(req.query.location) : '00';
    const durationSec = req.query.durationSec ? Number(req.query.durationSec) : 120;
    const endOffsetMinutes = req.query.endOffsetMinutes ? Number(req.query.endOffsetMinutes) : 60;

    const result = await manager.fetchRealWaveform({
      network,
      station,
      channel,
      location,
      durationSec,
      endOffsetMinutes,
    });

    if (!result.waveform) {
      res.status(result.httpStatus === 204 ? 200 : 502).json({
        waveform: null,
        error: result.error,
        httpStatus: result.httpStatus || 502,
      });
      return;
    }

    res.json({ waveform: result.waveform });
  });

  app.get('/api/eew/status', async (_req, res) => {
    await manager.ensureInitialized();
    const sources = manager.getSources();
    res.json(buildEEWEngineState(sources));
  });

  app.post('/api/eew/travel-time', (req, res) => {
    const distanceKm = Number(req.body?.distanceKm);
    const depthKm = Number(req.body?.depthKm ?? 10);
    if (!Number.isFinite(distanceKm) || distanceKm < 0 || distanceKm > 2000) {
      res.status(400).json({ error: 'Invalid distanceKm (expected 0..2000)' });
      return;
    }
    res.json(estimateArrivalTravelTimes(distanceKm, Number.isFinite(depthKm) ? depthKm : 10));
  });

  app.get('/api/notifications/config', (_req, res) => {
    res.json({
      browserNotificationsSupported: true,
      activeSubscriptionsCount: subscriptions.length,
    });
  });

  app.post('/api/notifications/subscribe', (req, res) => {
    const provinceFa = String(req.body?.provinceFa || 'تهران');
    const minMagnitude = Number(req.body?.minMagnitude ?? 4.0);
    const browserPermission = String(req.body?.browserPermission || 'default');
    const endpoint = req.body?.subscription?.endpoint ? String(req.body.subscription.endpoint) : undefined;

    const entry: AlertSubscription = {
      id: `sub_${Date.now()}`,
      endpoint,
      provinceFa,
      minMagnitude: Number.isFinite(minMagnitude) ? minMagnitude : 4.0,
      createdAt: new Date().toISOString(),
      browserPermission,
    };
    subscriptions.push(entry);

    res.json({
      saved: true,
      subscription: entry,
    });
  });

  // ---------------- Vite / Static Serving ----------------

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server, path: '/__vite_hmr' },
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`SEISMO IRAN server listening on http://0.0.0.0:${port}`);
    // Pre-warm seismic sources in background
    manager.ensureInitialized().catch(() => {});
  });
}

startServer();
