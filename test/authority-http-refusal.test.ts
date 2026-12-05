import test from 'node:test';
import assert from 'node:assert/strict';

import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..');

const PORT = 46000 + (process.pid % 1000);

interface Reply {
  status: string;
  reply: string;
}

function startServer(): Promise<{ child: ReturnType<typeof spawn>; stop: () => void }> {
  const child = spawn(
    process.platform === 'win32' ? 'npm.cmd' : 'npx',
    ['tsx', 'runtime/console-server.ts'],
    {
      cwd: ROOT,
      env: { ...process.env, SINK_CONSOLE_PORT: String(PORT) },
      stdio: ['ignore', 'ignore', 'pipe']
    }
  );

  let stderr = '';
  child.stderr?.on('data', chunk => { stderr += String(chunk); });

  const stop = () => { child.kill('SIGTERM'); };

  return Promise.race([
    (async () => {
      const deadline = Date.now() + 60_000;
      while (Date.now() < deadline) {
        try {
          const response = await fetch(`http://127.0.0.1:${PORT}/api/lake-yange/academy`);
          if (response.status === 421 || response.ok) {
            return { child, stop };
          }
        } catch {
          // not listening yet
        }
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      stop();
      throw new Error(`Console server did not start on port ${PORT}. stderr: ${stderr.slice(-2000)}`);
    })(),
    new Promise<never>((_, reject) => {
      child.once('exit', code => reject(new Error(`Server exited early (${code}). stderr: ${stderr.slice(-2000)}`)));
    })
  ]);
}

async function postPrimeMessage(message: string): Promise<Reply> {
  const response = await fetch(`http://127.0.0.1:${PORT}/api/prime/message`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-lake-yange-operator': 'console'
    },
    body: JSON.stringify({ message })
  });
  assert.equal(response.status, 200, `expected 200, got ${response.status}`);
  return await response.json() as Reply;
}

test('HTTP prime messages can no longer authorize plans or execute engineering', async () => {
  const { stop } = await startServer();

  try {
    // "authorize plan X" is refused with the terminal command.
    const authorizeReply = await postPrimeMessage('Prime, authorize the plan LY-PLAN-test-1');
    assert.equal(authorizeReply.status, 'HUMAN_ACTION_REQUIRED');
    assert.ok(
      authorizeReply.reply.includes('npm run clones:authorize -- <operator_id> LY-PLAN-test-1'),
      `reply should name the terminal command, got: ${authorizeReply.reply}`
    );

    // "execute authorization X" is refused with the terminal command.
    const authorizationId = `LY-AUTH-${'a'.repeat(32)}`;
    const executeReply = await postPrimeMessage(`Prime, execute authorization ${authorizationId}`);
    assert.equal(executeReply.status, 'HUMAN_ACTION_REQUIRED');
    assert.ok(
      executeReply.reply.includes(`npm run clones:execute -- ${authorizationId}`),
      `reply should name the terminal command, got: ${executeReply.reply}`
    );

    // A "build:" engineering command is refused over HTTP.
    const buildReply = await postPrimeMessage('build: create a proof module :: runtime/proof.ts');
    assert.equal(buildReply.status, 'HUMAN_ACTION_REQUIRED');
    assert.ok(
      buildReply.reply.includes('npm run clones:authorize') &&
        buildReply.reply.includes('npm run clones:execute'),
      `reply should point at the signed terminal flow, got: ${buildReply.reply}`
    );

    // Read-only answers still work: an unknown message classifies without authority.
    const plainReply = await postPrimeMessage('What is the capital of the Lake Yange world?');
    assert.ok(plainReply.status !== 'HUMAN_ACTION_REQUIRED');
  } finally {
    stop();
  }
});
