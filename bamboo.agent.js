// Evaluated by Magpie's embedded JavaScript engine. No imports, host APIs, or network.
export const agent = {
  id: 'bamboo',
  name: 'Bamboo',
  icon: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2NCIgaGVpZ2h0PSI2NCIgdmlld0JveD0iMCAwIDUxMiA1MTIiPgogIDxyZWN0IHg9IjEyIiB5PSIxMiIgd2lkdGg9IjQ4OCIgaGVpZ2h0PSI0ODgiIHJ4PSIxMTYiIGZpbGw9IiMwOTI3MjQiLz4KICA8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg3OS42IDczKSBzY2FsZSgxLjIpIj4KICAgIDxwYXRoIGQ9Ik0gMTIzIDUxIEMgMTQwIDMyIDE2NSAxMyAxODggMCBMIDE4OCAxMTYgQyAxODggMTI5IDE3NSAxNDAgMTU1IDE1MSBMIDExNiAxNzQgQyAxMjIgMTY2IDEyMyAxNTggMTIzIDE0NiBaIiBmaWxsPSIjNzBFNENFIi8+CiAgICA8cGF0aCBkPSJNIDEwOSAyMDQgQyAxMDkgMTk1IDEyMCAxODcgMTQwIDE3NyBDIDE2NiAxNjQgMTgwIDE1NiAxODggMTQ4IEwgMTg3IDI1MiBMIDEwOSAzMDUgWiIgZmlsbD0iIzcwRTRDRSIvPgogICAgPHBhdGggZD0iTSAwIDIyNSBDIDM1IDE3NCA2NyAxMzkgMTExIDEzMiBDIDk0IDE2NiA3NyAxODAgNTIgMTk0IFoiIGZpbGw9IiM3MEU0Q0UiLz4KICAgIDxwYXRoIGQ9Ik0gMTk4IDE0NCBDIDIxOCAxMDIgMjU0IDc5IDI5NCA2OSBDIDI2NiAxMTAgMjQ0IDEzNCAxOTggMTQ0IFoiIGZpbGw9IiM3MEU0Q0UiLz4KICA8L2c+Cjwvc3ZnPgo=',
  bin: 'bamboo',
  dir: '~/.bamboo',
  config: '~/.config/magpie-bamboo/selection.json',
  format: 'json',
  model: 'model',
  ua: ['bamboo'],
  // Magpie repeats a static notice on every switch. Bamboo owns first-time review.
};

function loopbackOrigin(value) {
  // The embedded engine need not provide URL. This admits only the origin
  // with an explicit port, not URL normalization, DNS names, or userinfo.
  const match = typeof value === 'string' &&
    /^(https?):\/\/(127\.0\.0\.1|\[::1\]):([0-9]{1,5})\/?$/.exec(value);
  const port = match && Number(match[3]);
  // Bamboo requires an explicit port after URL parsing strips default ports.
  if (!port || port > 65535 || port === (match[1] === 'https' ? 443 : 80)) {
    throw new Error('Bamboo requires a literal loopback Magpie gateway with an explicit non-default port.');
  }
  return match[1] + '://' + match[2] + ':' + port;
}

function nativeEndpoints(value) {
  const endpoints = [];
  if (!Array.isArray(value)) return endpoints;
  // The bound is applied before inspecting entries. Never persist arbitrary
  // provider endpoint strings (which may include a URL or untrusted metadata).
  for (let i = 0; i < Math.min(value.length, 64); i++) {
    let e = value[i];
    if (typeof e !== 'string' || e.length > 256) continue;
    if (/^\/v1beta\/models\/[^\s?#]+:(?:stream)?[Gg]enerateContent$/.test(e)) {
      e = '/v1beta/models/{model}:streamGenerateContent';
    } else if (e !== '/v1/chat/completions' && e !== '/v1/responses' && e !== '/v1/messages') {
      continue;
    }
    if (!endpoints.includes(e)) endpoints.push(e);
  }
  return endpoints;
}

// Match Bamboo's valid_model before Magpie writes any part of a selection.
function validModel(id) {
  if (typeof id !== 'string' || id.length === 0 || id.length > 512) return false;
  return id.split('/').every(part =>
    part !== '.' && part !== '..' && /^[A-Za-z0-9_.:+@-]+$/.test(part));
}

export function connect({ gateway, model } = {}) {
  if (!validModel(model?.id)) {
    throw new Error('Magpie did not provide a valid Bamboo model selection.');
  }
  // Magpie writes and restores the model and these dotted keys. In particular
  // return an explicit null for an unknown cap so a previous model's cap isn't
  // restored when inputs change. Gateway keys never enter the handoff.
  return {
    'handoff.version': 1,
    'handoff.gateway': loopbackOrigin(gateway?.url),
    'handoff.native_endpoints': nativeEndpoints(model.native_endpoints),
    'handoff.output_tokens': Number.isInteger(model.output) && model.output > 0 && model.output <= 4294967295
      ? model.output : null,
  };
}
