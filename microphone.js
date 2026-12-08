function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function stopTracks(stream) {
  for (const track of stream.getTracks()) track.stop();
}

export class MicrophoneRecorder {
  #decode;
  #generation = 0;
  #session = null;

  constructor({ decode }) {
    if (typeof decode !== 'function') throw new TypeError('A decode function is required.');
    this.#decode = decode;
  }

  async start() {
    if (this.#session) throw new Error('A recording operation is already active.');
    const browser = typeof window === 'undefined' ? undefined : window;
    const devices = browser?.navigator?.mediaDevices;
    const Recorder = browser?.MediaRecorder;
    if (!devices?.getUserMedia || typeof Recorder !== 'function' || !browser.Blob) {
      throw new Error('Microphone recording is not supported.');
    }
    const session = {
      generation: ++this.#generation, phase: 'starting', start: deferred(),
      stream: null, recorder: null, chunks: [], Blob: browser.Blob,
    };
    this.#session = session;
    this.#acquire(session, devices, Recorder);
    return session.start.promise;
  }

  async #acquire(session, devices, Recorder) {
    try {
      const stream = await devices.getUserMedia({ audio: true });
      if (!this.#current(session)) {
        stopTracks(stream);
        return;
      }
      session.stream = stream;
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
        .find(type => Recorder.isTypeSupported?.(type));
      const recorder = new Recorder(stream, mimeType ? { mimeType } : undefined);
      session.recorder = recorder;
      session.mimeType = recorder.mimeType || mimeType || '';
      recorder.onstart = () => {
        if (!this.#current(session) || session.phase !== 'starting') return;
        session.phase = 'recording';
        session.start.resolve();
      };
      recorder.ondataavailable = event => {
        if (this.#current(session) && event.data?.size > 0) session.chunks.push(event.data);
      };
      recorder.onerror = event => {
        if (this.#current(session)) this.#fail(session, event.error || new Error('Microphone recorder failed.'));
      };
      recorder.onstop = () => {
        if (!this.#current(session)) return;
        if (session.phase !== 'stopping') {
          this.#fail(session, new Error('Microphone recording stopped unexpectedly.'));
          return;
        }
        this.#complete(session);
      };
      recorder.start();
    } catch (error) {
      if (this.#current(session)) this.#fail(session, error);
    }
  }

  async stop() {
    const session = this.#session;
    if (session?.phase !== 'recording') throw new Error('The microphone is not recording.');
    session.phase = 'stopping';
    session.stop = deferred();
    try {
      session.recorder.stop();
    } catch (error) {
      this.#fail(session, error);
    }
    return session.stop.promise;
  }

  async #complete(session) {
    session.phase = 'decoding';
    this.#release(session);
    try {
      const blob = new session.Blob(session.chunks, { type: session.mimeType || session.chunks[0]?.type || '' });
      session.chunks = [];
      if (!blob.size) throw new Error('The microphone recording is empty.');
      const bytes = await blob.arrayBuffer();
      if (!this.#current(session)) return;
      const buffer = await this.#decode(bytes);
      if (!this.#current(session)) return;
      if (!buffer || !Number.isFinite(buffer.duration) || buffer.duration <= 0) {
        throw new Error('The decoded microphone recording is invalid or empty.');
      }
      this.#session = null;
      session.stop.resolve(buffer);
    } catch (error) {
      if (this.#current(session)) this.#fail(session, error);
    }
  }

  cancel() {
    const session = this.#session;
    ++this.#generation;
    if (!session) return;
    const error = new Error('Microphone recording was cancelled.');
    error.name = 'AbortError';
    this.#fail(session, error);
  }

  #current(session) {
    return this.#session === session && session.generation === this.#generation;
  }

  #fail(session, error) {
    this.#session = null;
    this.#release(session);
    session.chunks = [];
    session.start.reject(error);
    session.stop?.reject(error);
  }

  #release(session) {
    const recorder = session.recorder;
    session.recorder = null;
    if (recorder) {
      recorder.onstart = recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      if (recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* Tracks are released even if the recorder cannot stop. */ }
      }
    }
    if (session.stream) {
      stopTracks(session.stream);
      session.stream = null;
    }
  }
}
