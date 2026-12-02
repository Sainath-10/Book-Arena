import { spawn } from 'node:child_process';
import net from 'node:net';

// One command starts the whole stack: in-memory MongoDB, the API and Vite.
// The API is only started once the database port accepts connections, otherwise
// the server exits on startup and the browser shows "The Book Arena API is not
// responding". No root dependency is required.
const DEFAULTS = { host: '127.0.0.1', port: 27018, timeoutMs: 60000 };

const children = [];
let shuttingDown = false;

function stopAll(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 1500);
}

function run(name, args) {
  const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });

  children.push(child);

  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      for (const line of chunk.split(/\r?\n/)) {
        if (line.trim()) process.stdout.write(`[${name}] ${line}\n`);
      }
    });
  }

  child.on('exit', (code) => {
    if (!shuttingDown) {
      process.stdout.write(`[${name}] exited with code ${code}\n`);
      stopAll(code ?? 0);
    }
  });

  return child;
}

function waitForPort({ host, port, timeoutMs }) {
  const deadline = Date.now() + timeoutMs;

  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = net.connect({ host, port });
      socket.setTimeout(1500);
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      const retry = () => {
        socket.destroy();
        if (Date.now() > deadline) {
          reject(new Error(`Timed out waiting for ${host}:${port}`));
          return;
        }
        setTimeout(attempt, 500);
      };
      socket.once('error', retry);
      socket.once('timeout', retry);
    };

    attempt();
  });
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

run('db ', ['run', 'dev:db', '--prefix', 'server']);

try {
  await waitForPort(DEFAULTS);
  process.stdout.write('[db ] in-memory MongoDB is accepting connections\n');
} catch (error) {
  process.stdout.write(`[db ] ${error.message}\n`);
  stopAll(1);
}

run('api', ['run', 'dev', '--prefix', 'server']);
run('web', ['run', 'dev', '--prefix', 'client']);
