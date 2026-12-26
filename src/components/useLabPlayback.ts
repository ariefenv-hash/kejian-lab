import { useEffect, useRef, useState } from 'react';

/** 统一播放控制：归一化进度 t、真实秒、倍速、关键帧单步、逐帧推进。 */
export function useLabPlayback(duration: number, stages: number[], resetKey: string) {
  const [t, setT] = useState(0);          // 归一化 0..1
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const raf = useRef(0), last = useRef(0);
  const d = Math.max(.001, duration);
  const timeSec = t * d;

  useEffect(() => { setT(0); setPlaying(false); }, [resetKey]);

  useEffect(() => {
    if (!playing) return;
    last.current = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(64, now - last.current); last.current = now;
      setT(p => {
        const n = p + (dt / 1000) * speed / d;
        if (n >= 1) { setPlaying(false); return 1; }
        return n;
      });
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, speed, d]);

  const seek = (sec: number) => { setPlaying(false); setT(Math.max(0, Math.min(1, sec / d))); };
  const stepOnce = () => {
    const s = stages.filter(x => x > timeSec + 1e-6).sort((a, b) => a - b);
    seek(s.length ? s[0] : Math.min(d, timeSec + d / 20));
  };
  const play = () => { if (t >= 1 - 1e-6) setT(0); setPlaying(true); };
  const reset = () => { setPlaying(false); setT(0); };

  return {
    t, setT, playing, speed, setSpeed, timeSec, duration: d,
    play, pause: () => setPlaying(false), seek, stepOnce, reset,
    onPlayToggle: () => (playing ? setPlaying(false) : play()),
    setPlaying,
  };
}
