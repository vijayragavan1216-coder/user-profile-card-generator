import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {spawn} from 'child_process';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const MAX_BODY_BYTES = 16 * 1024;

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

const PYTHON_VALIDATE_BRIDGE = `
import json, sys, types
from urllib.parse import urlparse

flask_stub = types.ModuleType("flask")
class _DummyApp:
    def __init__(self, *a, **kw): self.config = {}
    def after_request(self, f): return f
    def route(self, *a, **kw): return lambda f: f
    def errorhandler(self, *a, **kw): return lambda f: f
flask_stub.Flask = _DummyApp
flask_stub.jsonify = lambda x: x
flask_stub.render_template = lambda *a, **kw: ""
flask_stub.request = None
sys.modules["flask"] = flask_stub

wz_exc = types.ModuleType("werkzeug.exceptions")
wz_exc.HTTPException = Exception
wz = types.ModuleType("werkzeug")
wz.exceptions = wz_exc
sys.modules["werkzeug"] = wz
sys.modules["werkzeug.exceptions"] = wz_exc

sys.path.insert(0, sys.argv[1])
import app as flask_app

raw = sys.stdin.read()
try:
    payload = json.loads(raw)
except Exception:
    print(json.dumps({
        "status": 400,
        "body": {
            "error": "Malformed JSON payload. Please check your request body.",
            "errors": {"payload": "Malformed JSON payload. Please check your request body."}
        }
    }))
    sys.exit(0)

cleaned, errors = flask_app.validate_profile_payload(payload)
if errors or cleaned is None:
    first_msg = next(iter(errors.values()))
    summary = f"{len(errors)} fields need attention: {first_msg}" if len(errors) > 1 else first_msg
    print(json.dumps({"status": 400, "body": {"error": summary, "errors": errors}}))
else:
    print(json.dumps({"status": 200, "body": {"message": "Profile generated successfully.", "profile": cleaned}}))
`;

function runPythonValidator(appDir: string, rawBody: string): Promise<{status: number; body: Record<string, unknown>}> {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-c', PYTHON_VALIDATE_BRIDGE, appDir], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Validation timed out'));
    }, 5000);

    child.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(stderr || `Python exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(err);
      }
    });

    child.stdin.write(rawBody);
    child.stdin.end();
  });
}

export default defineConfig(() => {
  const profileProjectDir = path.resolve(__dirname, 'profile-card-generator');
  const profileStaticDir = path.resolve(profileProjectDir, 'static');

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'profile-card-generator-preview',
        configureServer(server) {
          // Serve /static/* directly from profile-card-generator/static
          server.middlewares.use('/static', (req, res, next) => {
            const urlPath = (req.url || '/').split('?')[0];
            const requestedRel = decodeURIComponent(urlPath).replace(/^\/+/, '');
            const resolvedPath = path.resolve(profileStaticDir, requestedRel);
            if (!resolvedPath.startsWith(profileStaticDir + path.sep)) {
              res.statusCode = 403;
              res.end('Forbidden');
              return;
            }
            if (!fs.existsSync(resolvedPath) || fs.statSync(resolvedPath).isDirectory()) {
              next();
              return;
            }
            const ext = path.extname(resolvedPath).toLowerCase();
            res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            fs.createReadStream(resolvedPath).pipe(res);
          });

          // Proxy POST /profile straight into profile-card-generator/app.py validation
          server.middlewares.use('/profile', (req, res) => {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('X-Content-Type-Options', 'nosniff');

            if (req.method !== 'POST') {
              res.statusCode = 405;
              res.end(JSON.stringify({error: 'Method not allowed for this endpoint.'}));
              return;
            }

            const contentType = String(req.headers['content-type'] || '').toLowerCase();
            if (!contentType.includes('application/json')) {
              res.statusCode = 400;
              res.end(
                JSON.stringify({
                  error: 'Content-Type must be application/json with a valid JSON body.',
                  errors: {payload: 'Content-Type must be application/json with a valid JSON body.'},
                }),
              );
              return;
            }

            const chunks: Buffer[] = [];
            let totalBytes = 0;
            let aborted = false;

            req.on('data', (chunk: Buffer) => {
              totalBytes += chunk.length;
              if (totalBytes > MAX_BODY_BYTES) {
                aborted = true;
                res.statusCode = 413;
                res.end(JSON.stringify({error: 'Request body exceeds the 16 KB limit.'}));
                req.destroy();
                return;
              }
              chunks.push(chunk);
            });

            req.on('end', () => {
              if (aborted) return;
              const rawBody = Buffer.concat(chunks).toString('utf-8');
              runPythonValidator(profileProjectDir, rawBody)
                .then((result) => {
                  res.statusCode = result.status;
                  res.end(JSON.stringify(result.body));
                })
                .catch(() => {
                  res.statusCode = 500;
                  res.end(JSON.stringify({error: 'An unexpected server error occurred.'}));
                });
            });
          });
        },
        apply: 'serve',
      },
      // Copies profile-card-generator/static and src/assets into dist/ on build.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const distStatic = path.resolve(distDir, 'static');
          if (fs.existsSync(distDir) && fs.existsSync(profileStaticDir)) {
            fs.cpSync(profileStaticDir, distStatic, {recursive: true, force: true});
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
