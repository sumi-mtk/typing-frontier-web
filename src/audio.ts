export type Cue = 'key' | 'miss' | 'reward' | 'build';
type OutputContext = AudioContext & { setSinkId?: (id: string) => Promise<void> };

export function createAudio() {
  let context: OutputContext | undefined;
  let connecting: Promise<void> | undefined;
  let sequence = 0;
  return {
    async prepare() {
      if (context) return connecting;
      // Chrome では既定の出力先を同期で開くと初回の描画や入力が止まる。
      const options = { sampleRate: 48000, sinkId: { type: 'none' } };
      const audio: OutputContext = new AudioContext(
        'setSinkId' in AudioContext.prototype ? options : undefined,
      );
      context = audio;
      if (!audio.setSinkId) return;
      connecting = audio.setSinkId('');
      try {
        await connecting;
      } catch (error) {
        if (context === audio) throw error;
      } finally {
        if (context === audio) connecting = undefined;
      }
    },
    async play(cue: Cue) {
      const audio = context;
      if (!audio) return;
      const id = ++sequence;
      const output = connecting;
      // resume は操作中に呼ぶ。出力先の確定時に一時停止するブラウザでは完了後にも再開を待つ。
      try {
        if (audio.state === 'suspended') await audio.resume();
        if (output) {
          await output;
          if (audio === context && audio.state === 'suspended') await audio.resume();
        }
      } catch (error) {
        // 消音で閉じた context の失敗は、再生エラーとして扱わない。
        if (audio !== context) return;
        throw error;
      }
      // 準備中の効果音は最新の一つだけ鳴らす。
      if (id !== sequence || audio !== context || audio.state !== 'running') return;
      const t = audio.currentTime;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const duration = { key: 0.083, miss: 0.096, reward: 0.35, build: 0.46 }[cue];
      oscillator.type = cue === 'miss' ? 'triangle' : 'sine';
      oscillator.frequency.setValueAtTime({ key: 710, miss: 145, reward: 590, build: 298 }[cue], t);
      oscillator.frequency.exponentialRampToValueAtTime(
        { key: 390, miss: 96, reward: 1190, build: 890 }[cue],
        t + duration * 0.42,
      );
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.043, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(t);
      oscillator.stop(t + duration);
    },
    async close() {
      const audio = context;
      context = undefined;
      connecting = undefined;
      await audio?.close();
    },
  };
}
