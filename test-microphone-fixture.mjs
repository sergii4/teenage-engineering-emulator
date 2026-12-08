// Test-only input stream; recording and decoding still use native browser APIs.
export async function installTestMicrophone(page) {
  await page.addInitScript(() => {
    const mediaDevices = window.navigator.mediaDevices;
    mediaDevices.getUserMedia = async () => {
      const Context = window.AudioContext || window.webkitAudioContext;
      const context = new Context();
      await context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const destination = context.createMediaStreamDestination();
      oscillator.frequency.value = 440;
      gain.gain.value = 0.25;
      oscillator.connect(gain).connect(destination);
      oscillator.start();
      for (const track of destination.stream.getTracks()) {
        const stop = track.stop.bind(track);
        track.stop = () => {
          stop();
          oscillator.stop();
          void context.close();
        };
      }
      return destination.stream;
    };
  });
}
