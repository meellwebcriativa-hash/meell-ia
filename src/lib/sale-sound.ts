/** Som curto de caixa registradora, gerado no navegador (sem arquivo externo). */
export async function playSaleSound(volume = 70): Promise<boolean> {
  const AudioContextClass =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return false;

  const context = new AudioContextClass();
  try {
    if (context.state === "suspended") await context.resume();
    const gain = context.createGain();
    gain.connect(context.destination);
    const level = Math.min(1, Math.max(0, volume / 100)) * 0.18;
    const now = context.currentTime;

    // "Ching" metálico + clique curto de caixa: duas notas agudas que decaem rápido.
    [
      { frequency: 1320, start: 0, duration: 0.16 },
      { frequency: 1760, start: 0.09, duration: 0.22 },
      { frequency: 880, start: 0.2, duration: 0.12 },
    ].forEach(({ frequency, start, duration }) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(frequency, now + start);
      envelope.gain.setValueAtTime(0.0001, now + start);
      envelope.gain.exponentialRampToValueAtTime(Math.max(level, 0.001), now + start + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
      oscillator.connect(envelope);
      envelope.connect(gain);
      oscillator.start(now + start);
      oscillator.stop(now + start + duration + 0.02);
    });

    await new Promise<void>((resolve) => {
      window.setTimeout(() => {
        void context.close().catch(() => undefined);
        resolve();
      }, 420);
    });
    return true;
  } catch {
    void context.close().catch(() => undefined);
    return false;
  }
}
