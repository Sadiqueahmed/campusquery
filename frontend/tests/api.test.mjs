import test from 'node:test';
import assert from 'node:assert/strict';
import { sendQuestion, exportCsv, fetchHistory, clearHistory, checkHealth } from '../src/api.js';

test('sendQuestion sends question and conversation history', async () => {
  let capturedUrl = '';
  let capturedOpts = null;
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (url, opts) => {
    capturedUrl = url;
    capturedOpts = opts;
    return {
      ok: true,
      json: async () => ({ answer: 'ok', row_count: 0 }),
    };
  };

  try {
    const history = [{ role: 'user', content: 'Hi', sql: null }];
    const data = await sendQuestion('Show CS students', history);
    assert.equal(capturedUrl, '/api/chat');
    assert.equal(capturedOpts.method, 'POST');
    assert.deepEqual(JSON.parse(capturedOpts.body), {
      question: 'Show CS students',
      history,
    });
    assert.equal(data.answer, 'ok');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('api helpers surface server error messages cleanly', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    json: async () => ({ error: { message: 'Unsafe query blocked' } }),
  });

  try {
    await assert.rejects(() => sendQuestion('DROP TABLE students'), /Unsafe query blocked/);
    await assert.rejects(() => exportCsv('DROP TABLE students'), /Unsafe query blocked/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('health and history endpoints parse JSON responses', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET' });
    return {
      ok: true,
      json: async () => (url === '/api/history' && opts.method === 'DELETE' ? { cleared: true } : []),
    };
  };

  try {
    await checkHealth();
    await fetchHistory();
    const cleared = await clearHistory();
    assert.deepEqual(cleared, { cleared: true });
    assert.deepEqual(calls, [
      { url: '/api/health', method: 'GET' },
      { url: '/api/history', method: 'GET' },
      { url: '/api/history', method: 'DELETE' },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
