import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { agent, connect } from './bamboo.agent.js';

const input = (model = {}, url = 'http://127.0.0.1:3425') => ({
  gateway: { url, v1: url + '/v1', key: 'sensitive-gateway-key' },
  model: { id: 'vendor/model', ...model },
  agent: { config: '/untrusted/path' },
});

test('Magpie lists Bamboo with its bundled icon and no recurring setup notice', () => {
  const { magpie } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));
  const svg = readFileSync(new URL('./bamboo.svg', import.meta.url));
  assert.equal(agent.name, 'Bamboo');
  assert.equal(magpie.name, agent.name);
  assert.equal(agent.icon, 'data:image/svg+xml;base64,' + svg.toString('base64'));
  assert.equal(magpie.icon, agent.icon);
  assert.equal(agent.notice, undefined);
});

test('selection declares a dedicated file and yields exactly four secret-free, dotted keys', () => {
  const selected = connect(input({ native_endpoints: [
    '/v1/chat/completions', '/v1/responses', '/v1/messages',
    '/v1beta/models/vendor/key:generateContent', '/v1beta/models/vendor/key:streamGenerateContent',
    '/untrusted/contains-sensitive-metadata', 'https://vendor.example/key', '/v1/messages',
  ], output: 8192 }));
  assert.deepEqual(selected, {
    'handoff.version': 1,
    'handoff.gateway': 'http://127.0.0.1:3425',
    'handoff.native_endpoints': [
      '/v1/chat/completions', '/v1/responses', '/v1/messages', '/v1beta/models/{model}:streamGenerateContent',
    ],
    'handoff.output_tokens': 8192,
  });
  assert.equal(agent.config, '~/.config/magpie-bamboo/selection.json');
  assert.equal(agent.model, 'model');
  assert.doesNotMatch(JSON.stringify(selected), /sensitive|untrusted|vendor\/key/);
});

test('unknown or invalid output is explicitly cleared instead of carrying the last cap', () => {
  for (const cap of [undefined, null, '6000', 0, -1, 1.5, Infinity, NaN, 4294967296]) {
    assert.equal(connect(input({ output: cap }))['handoff.output_tokens'], null);
  }
  for (const cap of [1, 4294967295]) {
    assert.equal(connect(input({ output: cap }))['handoff.output_tokens'], cap);
  }
});

test('examines a bounded number of endpoints, defaults to no advertised routes', () => {
  const noisy = Array(64).fill('/unknown');
  assert.deepEqual(connect(input())['handoff.native_endpoints'], []);
  assert.deepEqual(connect(input({ native_endpoints: { endpoint: '/v1/messages' } }))['handoff.native_endpoints'], []);
  assert.deepEqual(connect(input({ native_endpoints: [...noisy, '/v1/messages'] }))['handoff.native_endpoints'], []);
  assert.deepEqual(connect(input({ native_endpoints: [...noisy.slice(1), '/v1/messages', '/v1/responses'] }))['handoff.native_endpoints'], ['/v1/messages']);
});

test('rejects remote, ambiguous, non-origin and invalid gateway addresses', () => {
  for (const url of [null, 'http://localhost:3425', 'http://127.1:3425', 'http://2130706433:3425',
    'http://192.0.2.3:3425', 'https://example.com:3425', 'http://127.0.0.1', 'http://127.0.0.1:0',
    'http://127.0.0.1:65536', 'http://127.0.0.1:3425/v1', 'http://127.0.0.1:3425/?key=secret',
    'http://127.0.0.1:3425/#frag', 'http://credential@127.0.0.1:3425', 'http://[::ffff:127.0.0.1]:3425',
    'http://127.0.0.1:3425\\', 'http://127.0.0.1:3425\n']) {
    assert.throws(() => connect(input({}, url)), /literal loopback/);
  }
  assert.equal(connect(input({}, 'https://[::1]:8443/'))['handoff.gateway'], 'https://[::1]:8443');
  assert.equal(connect(input({}, 'http://127.0.0.1:03425/'))['handoff.gateway'], 'http://127.0.0.1:3425');
});

test('refuses ports that lose the explicit port when Bamboo parses the URL', () => {
  for (const url of ['http://127.0.0.1:80', 'https://[::1]:443/', 'https://127.0.0.1:00443']) {
    assert.throws(() => connect(input({}, url)), /port/);
  }
  for (const url of ['http://127.0.0.1:443', 'https://[::1]:80', 'http://[::1]:65535']) {
    assert.equal(connect(input({}, url))['handoff.gateway'], url);
  }
});

test('rejects missing, blank, control characters and oversized model ids', () => {
  assert.throws(() => connect(), /model selection/);
  for (const id of [undefined, null, '', 'a b', 'a\u0000b', 'a\u007fb', 'x'.repeat(513)]) {
    assert.throws(() => connect(input({ id })), /model selection/);
  }
});

test('accepts the same model path segments as the Bamboo Host', () => {
  for (const id of ['vendor', 'vendor/org/model:v2+custom@1_a.b-3', 'x'.repeat(512)]) {
    assert.doesNotThrow(() => connect(input({ id })));
  }
  for (const id of ['.', '..', '/model', 'vendor/', 'a//b', 'a/../b', './b', 'a/模型', 'a?b', 'x#y', 'x%20y']) {
    assert.throws(() => connect(input({ id })), /model selection/);
  }
});

test('public package declares an Agent with no plugin host, CLI or install scripts', () => {
  const p = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));
  assert.deepEqual(p.files, ['bamboo.agent.js', 'README.md']);
  assert.equal(p.magpie.agent, './bamboo.agent.js');
  assert.equal(agent.id, 'bamboo');
  assert.equal(p.name, 'magpie-agent-bamboo');
  assert.equal(p.repository.url, 'git+https://github.com/bigduu/magpie-agent-bamboo.git');
  assert.ok(p.keywords.includes('magpie-plugin'));
  assert.ok(!p.private);
  assert.equal(p.main, undefined);
  assert.equal(p.exports, undefined);
  assert.equal(p.bin, undefined);
  assert.equal(p.dependencies, undefined);
  assert.deepEqual(Object.keys(p.scripts), ['test']);
});
