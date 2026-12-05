import { useEffect, useRef, useState } from 'react';

export interface AudioSegmentTrack {
  segmentId: string;
  label: string;
  src: string;
  transcript: string;
  source?: 'tts' | 'human' | 'placeholder';
  reviewStatus: 'draft' | 'reviewed';
}

export interface AudioPlayerProps {
  src: string | null;
  transcript: string;
  reviewStatus: 'draft' | 'reviewed';
  source?: 'tts' | 'human' | 'placeholder';
  segments?: AudioSegmentTrack[];
  forceUnavailable?: boolean;
}

export function AudioPlayer({
  src,
  transcript,
  reviewStatus,
  source = 'tts',
  segments,
  forceUnavailable = false,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const trackList = segments && segments.length > 0 ? segments : null;

  const [activeIdx, setActiveIdx] = useState(0);
  const [playAllActive, setPlayAllActive] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.75 | 1>(1);
  const [progress, setProgress] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);

  const activeSegment = trackList ? (trackList[activeIdx] ?? trackList[0]) : null;
  const effectiveSrc = activeSegment ? activeSegment.src : src;
  const effectiveTranscript = activeSegment ? activeSegment.transcript : transcript;
  const effectiveStatus = activeSegment ? activeSegment.reviewStatus : reviewStatus;
  const effectiveSource = activeSegment ? (activeSegment.source ?? 'tts') : source;

  const [audioFailed, setAudioFailed] = useState(!effectiveSrc || forceUnavailable);

  // Stop audio immediately on unmount (e.g. Quick Exit or navigation away)
  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (el) {
        el.pause();
        el.currentTime = 0;
      }
    };
  }, [effectiveSrc, forceUnavailable]);

  // Pause audio automatically when tab becomes hidden
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setPlaying(false);
        setPlayAllActive(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Reset state if card source changes
  useEffect(() => {
    setHasStarted(false);
    setPlaying(false);
    setPlayAllActive(false);
    setProgress(0);
    setAudioFailed(!effectiveSrc || forceUnavailable);
  }, [effectiveSrc, forceUnavailable]);

  const startPlayback = async () => {
    const el = audioRef.current;
    if (!el || !effectiveSrc || forceUnavailable) {
      setAudioFailed(true);
      return;
    }
    setHasStarted(true);
    el.playbackRate = speed;
    try {
      await el.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
      setPlayAllActive(false);
      setAudioFailed(true);
    }
  };

  const handlePlayToggle = async () => {
    if (audioFailed || !effectiveSrc) return;
    const el = audioRef.current;
    if (!el) {
      setAudioFailed(true);
      return;
    }

    if (playing) {
      el.pause();
      setPlaying(false);
      setPlayAllActive(false);
      return;
    }

    await startPlayback();
  };

  const handleReplay = async () => {
    const el = audioRef.current;
    if (!el || audioFailed || !effectiveSrc) return;
    el.currentTime = 0;
    setProgress(0);
    await startPlayback();
  };

  const handleSelectSegment = async (idx: number, autoStart = true) => {
    setActiveIdx(idx);
    setPlayAllActive(false);
    setProgress(0);
    setAudioFailed(false);
    if (autoStart) {
      setHasStarted(true);
      // Let React bind updated src before invoking play() on the next tick
      setTimeout(() => {
        void startPlayback();
      }, 0);
    }
  };

  const handlePlayAll = () => {
    if (!trackList || trackList.length === 0) {
      void handlePlayToggle();
      return;
    }
    setActiveIdx(0);
    setPlayAllActive(true);
    setAudioFailed(false);
    setHasStarted(true);
    setTimeout(() => {
      void startPlayback();
    }, 0);
  };

  const toggleSpeed = () => {
    const next: 0.75 | 1 = speed === 1 ? 0.75 : 1;
    setSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const showDraftVoiceTag = effectiveSource === 'tts' || effectiveStatus === 'draft';

  if (audioFailed || !effectiveSrc) {
    return (
      <div className="sp-audio-box" aria-label="Voice transcript fallback">
        <div className="sp-audio-meta">
          {showDraftVoiceTag && <span className="badge warn">draft voice</span>}
          <span className="hint">Audio unavailable — showing transcript instead.</span>
        </div>
        <p className="sp-audio-transcript">{effectiveTranscript}</p>
      </div>
    );
  }

  return (
    <div className="sp-audio-box" aria-label="Voice prompt player">
      {!hasStarted && (
        <p className="sp-audio-caution">Keep volume low: Sound may be heard by others nearby.</p>
      )}

      <div className="sp-audio-meta">
        {showDraftVoiceTag && <span className="badge warn">draft voice</span>}
        {activeSegment && <span className="hint">{activeSegment.label}</span>}
      </div>

      {/* Never autoplay; lazy-load only on explicit Play */}
      <audio
        ref={audioRef}
        src={hasStarted ? effectiveSrc : undefined}
        preload="none"
        onTimeUpdate={() => {
          const el = audioRef.current;
          if (el && el.duration > 0) {
            setProgress(Math.round((el.currentTime / el.duration) * 100));
          }
        }}
        onEnded={() => {
          if (playAllActive && trackList && activeIdx + 1 < trackList.length) {
            const next = activeIdx + 1;
            setActiveIdx(next);
            setProgress(0);
            setTimeout(() => {
              void startPlayback();
            }, 0);
          } else {
            setPlaying(false);
            setPlayAllActive(false);
            setProgress(100);
          }
        }}
        onError={() => {
          setPlaying(false);
          setPlayAllActive(false);
          setAudioFailed(true);
        }}
      />

      {trackList && trackList.length > 1 && (
        <div className="sp-audio-segments" role="group" aria-label="Card audio segments">
          <button
            type="button"
            className={`sp-segment-pill${playAllActive ? ' active' : ''}`}
            onClick={handlePlayAll}
          >
            Play all
          </button>
          {trackList.map((seg, idx) => (
            <button
              key={seg.segmentId}
              type="button"
              className={`sp-segment-pill${idx === activeIdx && !playAllActive ? ' active' : ''}`}
              onClick={() => void handleSelectSegment(idx)}
            >
              {seg.label}
            </button>
          ))}
        </div>
      )}

      <div className="sp-audio-controls">
        <button type="button" className="sp-chat-send" onClick={() => void handlePlayToggle()}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="sp-outline-pill" onClick={() => void handleReplay()}>
          Replay
        </button>
        <button type="button" className="sp-outline-pill" onClick={toggleSpeed}>
          {speed}x
        </button>
        <button
          type="button"
          className="sp-outline-pill"
          aria-expanded={showTranscript}
          onClick={() => setShowTranscript((v) => !v)}
        >
          {showTranscript ? 'Hide transcript' : 'Transcript'}
        </button>
      </div>

      <div className="progress" aria-label="Audio progress" style={{ marginBottom: 0 }}>
        <span style={{ width: `${progress}%` }} />
      </div>

      {showTranscript && <p className="sp-audio-transcript">{effectiveTranscript}</p>}
    </div>
  );
}
