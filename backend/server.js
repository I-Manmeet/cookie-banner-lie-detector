const express = require('express');
const cors = require('cors');
const path = require('path');
const dns = require('dns').promises;
const { spawn } = require('child_process');
const { auditWebsite } = require('./auditor');

const app = express();
app.use(cors());
app.use(express.json());

const PYTHON_BIN = path.join(__dirname, '..', 'ml-pipeline', 'venv', 'bin', 'python');
const PREDICT_SCRIPT = path.join(__dirname, '..', 'ml-pipeline', 'predict.py');

function isPrivateIP(ip) {
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    ip.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
  );
}

async function validatePublicUrl(rawUrl) {
  const normalized = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
  const parsed = new URL(normalized);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only HTTP/HTTPS URLs are permitted.');
  }
  if (parsed.hostname === 'localhost') {
    throw new Error('Localhost targets are blocked for security.');
  }
  const { address } = await dns.lookup(parsed.hostname);
  if (isPrivateIP(address)) {
    throw new Error('Private or internal network IP addresses are blocked.');
  }
  return normalized;
}

function runPythonPredictor(mode, payload = null) {
  return new Promise((resolve, reject) => {
    const py = spawn(PYTHON_BIN, [PREDICT_SCRIPT, mode]);
    let stdout = '';
    let stderr = '';

    py.stdout.on('data', (data) => (stdout += data.toString()));
    py.stderr.on('data', (data) => (stderr += data.toString()));

    py.on('close', (code) => {
      if (code !== 0) return reject(new Error(stderr || `Python exited with code ${code}`));
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error(`Invalid JSON from Python: ${stdout}`));
      }
    });

    if (payload) py.stdin.write(JSON.stringify(payload));
    py.stdin.end();
  });
}

app.get('/api/dashboard', async (req, res) => {
  try {
    const data = await runPythonPredictor('dashboard');
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/audit', async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  try {
    const safeUrl = await validatePublicUrl(url.trim());
    console.log(`Running live dual-visit audit for: ${safeUrl}`);
    const telemetry = await auditWebsite(safeUrl);
    if (!telemetry.rejectRun?.success || !telemetry.acceptRun?.success) {
      return res.status(502).json({ error: 'Failed to load website in headless browser', telemetry });
    }
    const prediction = await runPythonPredictor('predict', telemetry);
    res.json({
      telemetry,
      prediction,
      auditMetadata: {
        vantagePoint: 'Non-EU / Local Client IP',
        observationWindowMs: 3500,
        engine: 'Playwright Chromium Dual-Context'
      }
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

const PORT = 5001;
app.listen(PORT, () => console.log(`Backend running on http://localhost:${PORT}`));
