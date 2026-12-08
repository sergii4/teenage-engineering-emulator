import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Blob } from 'node:buffer';
import { MicrophoneRecorder } from '../microphone.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const audio = { duration: 1, length: 48000, numberOfChannels: 1 };

function setup(t, options = {}) {
  const tracks = [{ stops: 0, stop() { this.stops++; } }, { stops: 0, stop() { this.stops++; } }];
  const stream = { getTracks: () => tracks };
  const instances = [];
  const requests = [];
  class FakeMediaRecorder {
    static isTypeSupported(type) { return (options.types ?? ['audio/webm']).includes(type); }
    constructor(input, config) {
      if (options.constructorError) throw new Error('constructor failed');
      this.stream = input;
      this.config = config;
      this.mimeType = config?.mimeType ?? 'audio/default';
      this.state = 'inactive';
      this.stops = 0;
      instances.push(this);
    }
    start() {
      if (options.startError) throw new Error('start failed');
      this.state = 'recording';
      if (!options.manualStart) this.onstart?.();
    }
    stop() {
      this.stops++;
      if (options.stopError) throw new Error('stop failed');
      this.state = 'inactive';
      if (!options.manualStop) this.finish();
    }
    finish(parts = options.parts ?? ['final audio']) {
      for (const part of parts) this.ondataavailable?.({ data: new Blob([part]) });
      this.onstop?.();
    }
  }
  const browser = {
    Blob: options.Blob ?? Blob,
    MediaRecorder: FakeMediaRecorder,
    navigator: { mediaDevices: { getUserMedia: async request => {
      requests.push(request);
      if (options.permissionError) throw options.permissionError;
      return options.permission ? options.permission.promise : stream;
    } } },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: browser, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete globalThis.window;
  });
  const decoded = [];
  const recorder = new MicrophoneRecorder({ decode: async bytes => {
    decoded.push(bytes);
    if (options.decodeError) throw options.decodeError;
    return options.decode ? options.decode.promise : (options.audio ?? audio);
  } });
  t.after(() => recorder.cancel());
  return { recorder, browser, tracks, stream, instances, requests, decoded };
}

function released(tracks) {
  assert.ok(tracks.every(track => track.stops === 1));
}

test('records final chunks and decodes their ArrayBuffer', async t => {
  const { recorder, instances, requests, decoded, tracks } = setup(t);
  await recorder.start();
  assert.deepEqual(requests, [{ audio: true }]);
  assert.equal(instances[0].state, 'recording');
  instances[0].ondataavailable({ data: new Blob(['first ']) });
  assert.equal(await recorder.stop(), audio);
  assert.ok(decoded[0] instanceof ArrayBuffer);
  assert.equal(Buffer.from(decoded[0]).toString(), 'first final audio');
  released(tracks);
});

test('start waits for the recorder start event', async t => {
  const { recorder, instances } = setup(t, { manualStart: true });
  let started = false;
  const start = recorder.start().then(() => { started = true; });
  await tick();
  assert.equal(started, false);
  instances[0].onstart();
  await start;
  assert.equal(started, true);
});

for (const type of ['audio/mp4', 'audio/webm']) {
  test(`selects supported MIME ${type}`, async t => {
    const { recorder, instances } = setup(t, { types: [type] });
    await recorder.start();
    assert.equal(instances[0].config.mimeType, type);
    await recorder.stop();
  });
}

for (const noProbe of [false, true]) {
  test(`uses browser default when no MIME can be selected (no probe: ${noProbe})`, async t => {
    const { recorder, instances, browser } = setup(t, { types: [] });
    if (noProbe) browser.MediaRecorder.isTypeSupported = undefined;
    await recorder.start();
    assert.equal(instances[0].config, undefined);
    await recorder.stop();
  });
}

for (const api of ['navigator', 'mediaDevices', 'getUserMedia', 'MediaRecorder', 'Blob']) {
  test(`rejects missing ${api}`, async t => {
    const { recorder, browser, requests } = setup(t);
    if (api === 'navigator' || api === 'MediaRecorder' || api === 'Blob') delete browser[api];
    if (api === 'mediaDevices') delete browser.navigator.mediaDevices;
    if (api === 'getUserMedia') delete browser.navigator.mediaDevices.getUserMedia;
    await assert.rejects(recorder.start(), /support/i);
    assert.equal(requests.length, 0);
  });
}

test('rejects denied permission without decoding', async t => {
  const error = new Error('permission denied');
  const { recorder, decoded, instances } = setup(t, { permissionError: error });
  await assert.rejects(recorder.start(), error);
  assert.equal(instances.length, 0);
  assert.equal(decoded.length, 0);
});

for (const failure of ['constructorError', 'startError']) {
  test(`releases tracks on ${failure}`, async t => {
    const { recorder, tracks } = setup(t, { [failure]: true });
    await assert.rejects(recorder.start(), /failed/);
    released(tracks);
  });
}

for (const parts of [[], ['']]) {
  test(`rejects empty recording (${parts.length} chunks)`, async t => {
    const { recorder, decoded, tracks } = setup(t, { parts });
    await recorder.start();
    await assert.rejects(recorder.stop(), /empty/i);
    assert.equal(decoded.length, 0);
    released(tracks);
  });
}

for (const invalid of [{ duration: 0 }, { duration: NaN }, { duration: Infinity }, {}]) {
  test(`rejects invalid decoded duration ${invalid.duration}`, async t => {
    const { recorder, tracks } = setup(t, { audio: invalid });
    await recorder.start();
    await assert.rejects(recorder.stop(), /invalid|empty/i);
    released(tracks);
  });
}

test('propagates decode failure and releases tracks', async t => {
  const error = new Error('decode failed');
  const { recorder, tracks } = setup(t, { decodeError: error });
  await recorder.start();
  await assert.rejects(recorder.stop(), error);
  released(tracks);
});

test('releases tracks if recorder.stop throws', async t => {
  const { recorder, tracks } = setup(t, { stopError: true });
  await recorder.start();
  await assert.rejects(recorder.stop(), /stop failed/);
  released(tracks);
});

for (const phase of ['starting', 'recording', 'stopping']) {
  test(`cleans up recorder errors while ${phase}`, async t => {
    const { recorder, instances, tracks } = setup(t, { manualStart: phase === 'starting', manualStop: true });
    const start = recorder.start();
    let pending;
    if (phase === 'starting') pending = assert.rejects(start, /device failed/);
    else {
      await start;
      if (phase === 'stopping') pending = assert.rejects(recorder.stop(), /device failed/);
    }
    await tick();
    instances[0].onerror({ error: new Error('device failed') });
    if (pending) await pending;
    released(tracks);
    await assert.rejects(recorder.stop(), /record/i);
  });
}

test('stop is valid only while recording and duplicate start is rejected', async t => {
  const { recorder } = setup(t, { manualStop: true });
  await assert.rejects(recorder.stop(), /record/i);
  await recorder.start();
  await assert.rejects(recorder.start(), /active|progress|record/i);
  const stopping = recorder.stop();
  const cancelled = assert.rejects(stopping, { name: 'AbortError' });
  await assert.rejects(recorder.stop(), /record/i);
  recorder.cancel();
  await cancelled;
});

test('cancel rejects pending permission immediately and releases a late stream', async t => {
  const permission = deferred();
  const { recorder, tracks, stream, instances } = setup(t, { permission });
  const cancelled = assert.rejects(recorder.start(), { name: 'AbortError' });
  recorder.cancel();
  recorder.cancel();
  await cancelled;
  permission.resolve(stream);
  await tick();
  released(tracks);
  assert.equal(instances.length, 0);
});

test('cancel while waiting for start stops recorder and tracks', async t => {
  const { recorder, instances, tracks } = setup(t, { manualStart: true });
  const cancelled = assert.rejects(recorder.start(), { name: 'AbortError' });
  await tick();
  recorder.cancel();
  recorder.cancel();
  await cancelled;
  released(tracks);
  assert.equal(instances[0].stops, 1);
});

test('cancel while recording is safe to repeat', async t => {
  const { recorder, instances, tracks } = setup(t);
  await recorder.start();
  recorder.cancel();
  recorder.cancel();
  released(tracks);
  assert.equal(instances[0].stops, 1);
});

test('cancel while stopping settles stop and ignores late events after restart', async t => {
  const { recorder, instances, decoded } = setup(t, { manualStop: true });
  await recorder.start();
  const oldData = instances[0].ondataavailable;
  const oldStop = instances[0].onstop;
  const cancelled = assert.rejects(recorder.stop(), { name: 'AbortError' });
  recorder.cancel();
  await cancelled;
  await recorder.start();
  oldData({ data: new Blob(['stale']) });
  oldStop();
  instances[0].finish();
  const stopped = recorder.stop();
  instances[1].finish(['new audio']);
  assert.equal(await stopped, audio);
  assert.equal(decoded.length, 1);
  assert.equal(Buffer.from(decoded[0]).toString(), 'new audio');
});

for (const reject of [false, true]) {
  test(`cancel during decode settles stop and ignores late ${reject ? 'failure' : 'result'}`, async t => {
    const decode = deferred();
    const { recorder, tracks, decoded } = setup(t, { decode });
    await recorder.start();
    const cancelled = assert.rejects(recorder.stop(), { name: 'AbortError' });
    while (!decoded.length) await tick();
    released(tracks);
    recorder.cancel();
    recorder.cancel();
    await cancelled;
    if (reject) decode.reject(new Error('late decode failure'));
    else decode.resolve(audio);
    await tick();
  });
}

test('preserves the selected MIME on the combined Blob', async t => {
  let combinedType;
  class CaptureBlob extends Blob {
    constructor(parts, config) {
      super(parts, config);
      combinedType = this.type;
    }
  }
  const { recorder } = setup(t, { Blob: CaptureBlob, types: ['audio/mp4'] });
  await recorder.start();
  await recorder.stop();
  assert.equal(combinedType, 'audio/mp4');
});

test('cancel during Blob conversion rejects stop without calling decode', async t => {
  const reading = deferred();
  const entered = deferred();
  class PendingBlob extends Blob {
    arrayBuffer() {
      entered.resolve();
      return reading.promise;
    }
  }
  const { recorder, decoded, tracks } = setup(t, { Blob: PendingBlob });
  await recorder.start();
  const cancelled = assert.rejects(recorder.stop(), { name: 'AbortError' });
  await entered.promise;
  released(tracks);
  recorder.cancel();
  await cancelled;
  reading.resolve(new ArrayBuffer(8));
  await tick();
  assert.equal(decoded.length, 0);
});

test('propagates Blob conversion failure', async t => {
  class FailedBlob extends Blob {
    async arrayBuffer() { throw new Error('read failed'); }
  }
  const { recorder, tracks } = setup(t, { Blob: FailedBlob });
  await recorder.start();
  await assert.rejects(recorder.stop(), /read failed/);
  released(tracks);
});

for (const starting of [false, true]) {
  test(`cleans up an unexpected stop (starting: ${starting})`, async t => {
    const { recorder, instances, tracks } = setup(t, { manualStart: starting });
    const start = recorder.start();
    const rejected = starting ? assert.rejects(start, /unexpectedly/) : start;
    await tick();
    instances[0].state = 'inactive';
    instances[0].onstop();
    await rejected;
    released(tracks);
    await assert.rejects(recorder.stop(), /record/i);
  });
}

test('handles late permission denial after cancellation', async t => {
  const permission = deferred();
  const { recorder } = setup(t, { permission });
  const cancelled = assert.rejects(recorder.start(), { name: 'AbortError' });
  recorder.cancel();
  await cancelled;
  permission.reject(new Error('permission denied'));
  await tick();
});

test('late permission from a cancelled start cannot change the new recording', async t => {
  const permission = deferred();
  const { recorder, browser, tracks, stream } = setup(t, { permission });
  const cancelled = assert.rejects(recorder.start(), { name: 'AbortError' });
  recorder.cancel();
  await cancelled;
  const newTrack = { stops: 0, stop() { this.stops++; } };
  browser.navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [newTrack] });
  await recorder.start();
  permission.resolve(stream);
  await tick();
  released(tracks);
  assert.equal(newTrack.stops, 0);
  assert.equal(await recorder.stop(), audio);
  assert.equal(newTrack.stops, 1);
});
