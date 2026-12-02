import React from 'react';
import {
  AbsoluteFill,
  Video,
  Sequence,
  useVideoConfig,
  spring,
  interpolate,
  useCurrentFrame,
  Img,
  Audio,
  Series,
} from 'remotion';
import {
  EditProps,
  Overlay,
  ClickEffect,
  normalizeEditProps,
} from '../lib/types/edit';
import { computeCameraState, getPlaybackRateAtFrame } from './utils/camera-math';

const AnimatedOverlay: React.FC<{ overlay: Overlay }> = ({ overlay }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrance = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  const fade = interpolate(frame, [0, 10], [0, overlay.opacity ?? 1], {
    extrapolateRight: 'clamp',
  });

  const style: React.CSSProperties = {
    position: 'absolute',
    left: `${overlay.x}%`,
    top: `${overlay.y}%`,
    transform: `translate(-50%, -50%) scale(${overlay.scale || 1}) rotate(${overlay.rotation ?? 0}deg)`,
    opacity: overlay.opacity ?? 1,
    zIndex: 25,
  };

  if (overlay.animation === 'pop-in') {
    style.transform = `${style.transform} scale(${entrance})`;
  } else if (overlay.animation === 'fade-in') {
    style.opacity = fade;
  } else if (overlay.animation === 'slide-in') {
    const translateY = interpolate(entrance, [0, 1], [40, 0]);
    style.transform = `${style.transform} translateY(${translateY}px)`;
    style.opacity = entrance;
  }

  if (overlay.type === 'blur') {
    return (
      <div
        style={{
          ...style,
          width: `${overlay.width ?? 22}%`,
          height: `${overlay.height ?? 10}%`,
          backdropFilter: `blur(${overlay.blurAmount ?? 18}px)`,
          WebkitBackdropFilter: `blur(${overlay.blurAmount ?? 18}px)`,
          background: 'rgba(11, 9, 12, 0.25)',
          borderRadius: '12px',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      />
    );
  }

  if (overlay.type === 'box') {
    return (
      <div
        style={{
          ...style,
          width: `${overlay.width ?? 24}%`,
          height: `${overlay.height ?? 14}%`,
          border: `4px solid ${overlay.color ?? '#A52A3A'}`,
          borderRadius: '14px',
          background: `${overlay.color ?? '#A52A3A'}18`,
          boxShadow: `0 0 24px ${overlay.color ?? '#A52A3A'}55`,
        }}
      />
    );
  }

  if (overlay.type === 'arrow') {
    const color = overlay.color ?? '#A52A3A';
    return (
      <div style={style}>
        <svg width="120" height="56" viewBox="0 0 120 56" fill="none">
          <path
            d="M8 28H102M102 28L78 10M102 28L78 46"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {overlay.src && (
          <div
            style={{
              marginTop: 4,
              color: '#fff',
              fontSize: 22,
              fontWeight: 700,
              background: 'rgba(11,9,12,0.8)',
              padding: '4px 12px',
              borderRadius: 8,
              textAlign: 'center',
            }}
          >
            {overlay.src}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={style}>
      {overlay.type === 'image' && overlay.src && (
        <Img
          src={overlay.src}
          style={{
            maxWidth: '420px',
            borderRadius: '16px',
            boxShadow: '0 24px 48px rgba(0,0,0,0.45)',
          }}
        />
      )}
      {overlay.type === 'text' && (
        <div
          style={{
            color: overlay.color ?? '#FFFFFF',
            fontSize: '46px',
            fontWeight: 800,
            letterSpacing: '-0.02em',
            textShadow: '0 4px 16px rgba(0,0,0,0.45)',
            background: 'rgba(11,9,12,0.72)',
            border: '1px solid rgba(255,255,255,0.14)',
            padding: '12px 26px',
            borderRadius: '16px',
            whiteSpace: 'nowrap',
          }}
        >
          {overlay.src}
        </div>
      )}
    </div>
  );
};

const ClickEffectRenderer: React.FC<{ effect: ClickEffect }> = ({ effect }) => {
  const frame = useCurrentFrame();
  const duration = 22;
  const p = Math.max(0, Math.min(1, frame / duration));
  const color = effect.color || '#A52A3A';

  if (effect.style === 'spotlight') {
    const opacity = interpolate(p, [0, 0.2, 0.8, 1], [0, 0.9, 0.9, 0]);
    return (
      <div
        style={{
          position: 'absolute',
          left: `${effect.x}%`,
          top: `${effect.y}%`,
          width: 140,
          height: 140,
          transform: 'translate(-50%, -50%)',
          borderRadius: '50%',
          background: `radial-gradient(circle, ${color}55 0%, ${color}15 55%, transparent 72%)`,
          boxShadow: `0 0 40px ${color}66`,
          opacity,
          pointerEvents: 'none',
          zIndex: 22,
        }}
      />
    );
  }

  const ringScale = interpolate(p, [0, 1], [0.25, effect.style === 'ripple' ? 2.4 : 1.7]);
  const ringOpacity = interpolate(p, [0, 0.2, 1], [0.95, 0.85, 0]);

  return (
    <div
      style={{
        position: 'absolute',
        left: `${effect.x}%`,
        top: `${effect.y}%`,
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
        zIndex: 22,
      }}
    >
      <div
        style={{
          width: 64,
          height: 64,
          borderRadius: '50%',
          border: `4px solid ${color}`,
          background: effect.style === 'ripple' ? `${color}30` : 'transparent',
          transform: `scale(${ringScale})`,
          opacity: ringOpacity,
          boxShadow: `0 0 24px ${color}88`,
        }}
      />
      {effect.style === 'ripple' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: `2px solid #FFFFFF`,
            transform: `scale(${ringScale * 0.65})`,
            opacity: ringOpacity * 0.8,
          }}
        />
      )}
    </div>
  );
};

export const MainComposition: React.FC<EditProps> = (rawProps) => {
  const props = normalizeEditProps(rawProps);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const {
    videoUrl,
    overlays,
    audioUrl,
    audioStartFrame,
    clips,
    canvasStyle,
    crop,
    zooms,
    clickEffects,
    speedRegions,
    webcamTrack,
    captions,
    captionStyle,
  } = props;

  const validClips = clips ? clips.filter((c) => (c.durationInFrames || 0) > 0.1) : [];
  const camera = computeCameraState(frame, zooms, fps);
  const playbackRate = getPlaybackRateAtFrame(frame, speedRegions);

  const isFullBleed = canvasStyle?.mode === 'full-bleed';
  const paddingPct = isFullBleed ? 0 : (canvasStyle?.padding ?? 7);
  const borderRadius = isFullBleed ? 0 : (canvasStyle?.borderRadius ?? 20);
  const shadowStrength = isFullBleed ? 0 : (canvasStyle?.shadow ?? 65) / 100;

  const bgStyle: React.CSSProperties = {};
  if (!isFullBleed && canvasStyle) {
    if (canvasStyle.backgroundType === 'image' && canvasStyle.backgroundValue) {
      bgStyle.backgroundImage = `url(${canvasStyle.backgroundValue})`;
      bgStyle.backgroundSize = 'cover';
      bgStyle.backgroundPosition = 'center';
    } else {
      bgStyle.background = canvasStyle.backgroundValue || '#0B090C';
    }
    if (canvasStyle.backgroundBlur > 0) {
      bgStyle.filter = `blur(${canvasStyle.backgroundBlur}px)`;
      bgStyle.transform = 'scale(1.06)';
    }
  } else {
    bgStyle.backgroundColor = '#000000';
  }

  // True crop-to-fill + user interactive Pan/Scale transform
  const cropTop = crop?.top ?? 0;
  const cropRight = crop?.right ?? 0;
  const cropBottom = crop?.bottom ?? 0;
  const cropLeft = crop?.left ?? 0;
  const visibleW = Math.max(20, 100 - cropLeft - cropRight);
  const visibleH = Math.max(20, 100 - cropTop - cropBottom);
  const cropScaleX = 100 / visibleW;
  const cropScaleY = 100 / visibleH;
  const baseFrameScale = Math.max(1, Math.min(3, canvasStyle?.frameScale ?? 1));
  const cropScale = Math.max(cropScaleX, cropScaleY) * baseFrameScale;
  const cropCenterX = cropLeft + visibleW / 2;
  const cropCenterY = cropTop + visibleH / 2;
  const cropShiftX = 50 - cropCenterX + (canvasStyle?.panX ?? 0);
  const cropShiftY = 50 - cropCenterY + (canvasStyle?.panY ?? 0);

  // Webcam placement + zoom reaction
  const showWebcam = Boolean(webcamTrack?.enabled && webcamTrack?.url);
  const webcamBaseSize = webcamTrack?.size ?? 18;
  const webcamScale =
    webcamTrack?.reactToZoom && camera.zoomProgress > 0
      ? interpolate(camera.zoomProgress, [0, 1], [1, webcamTrack.zoomScale ?? 0.72])
      : 1;

  const webcamPosStyle: React.CSSProperties = {
    position: 'absolute',
    width: `${webcamBaseSize}%`,
    aspectRatio: (webcamTrack?.roundness ?? 50) >= 40 ? '1 / 1' : '16 / 10',
    borderRadius: `${webcamTrack?.roundness ?? 50}%`,
    overflow: 'hidden',
    zIndex: 30,
    boxShadow: webcamTrack?.shadow ? '0 22px 44px rgba(0,0,0,0.55)' : 'none',
    border: '2px solid rgba(255,255,255,0.18)',
    transform: `scale(${webcamScale}) ${webcamTrack?.mirror ? 'scaleX(-1)' : ''}`,
    transformOrigin: 'center',
  };

  if (webcamTrack?.position === 'custom') {
    webcamPosStyle.left = `${webcamTrack.x ?? 82}%`;
    webcamPosStyle.top = `${webcamTrack.y ?? 80}%`;
    webcamPosStyle.transform = `translate(-50%, -50%) ${webcamPosStyle.transform}`;
  } else if (webcamTrack?.position === 'bottom-left') {
    webcamPosStyle.left = '3.5%';
    webcamPosStyle.bottom = '4.5%';
  } else if (webcamTrack?.position === 'top-left') {
    webcamPosStyle.left = '3.5%';
    webcamPosStyle.top = '4.5%';
  } else if (webcamTrack?.position === 'top-right') {
    webcamPosStyle.right = '3.5%';
    webcamPosStyle.top = '4.5%';
  } else {
    webcamPosStyle.right = '3.5%';
    webcamPosStyle.bottom = '4.5%';
  }

  // Active caption chunk
  const activeCaptionIndex =
    captionStyle?.enabled && captions && captions.length > 0
      ? captions.findIndex((c) => frame >= c.startFrame && frame <= c.endFrame)
      : -1;
  const captionWindow =
    activeCaptionIndex >= 0 && captions
      ? captions.slice(
          Math.max(0, activeCaptionIndex - 2),
          Math.min(captions.length, activeCaptionIndex + 3)
        )
      : [];

  return (
    <AbsoluteFill style={{ backgroundColor: '#050507', overflow: 'hidden' }}>
      {/* Background layer (hidden in full-bleed mode) */}
      <AbsoluteFill style={bgStyle} />

      {/* Main video stage with padding + rounded frame + virtual camera zoom / ultra-zoom */}
      <AbsoluteFill
        style={{
          padding: `${paddingPct}%`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            borderRadius: `${borderRadius}px`,
            overflow: 'hidden',
            boxShadow:
              shadowStrength > 0
                ? `0 32px 80px rgba(0, 0, 0, ${0.75 * shadowStrength}), 0 0 0 1px rgba(255,255,255,0.08)`
                : 'none',
            backgroundColor: '#000',
          }}
        >
          {/* Virtual Camera Layer (Pure GPU-accelerated Zoom / Ultra Zoom + Crop-to-Fill — zero audio stutter) */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              transform: `scale3d(${camera.scale}, ${camera.scale}, 1) translate3d(${camera.translateXPercent}%, ${camera.translateYPercent}%, 0)`,
              transformOrigin: 'center center',
              willChange: 'transform',
              backfaceVisibility: 'hidden',
            }}
          >
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                transform:
                  cropScale > 1.001 || Math.abs(cropShiftX) > 0.05 || Math.abs(cropShiftY) > 0.05
                    ? `scale(${cropScale}) translate(${cropShiftX}%, ${cropShiftY}%)`
                    : undefined,
                transformOrigin: 'center center',
              }}
            >
              {validClips.length > 0 ? (
                <Series>
                  {validClips.map((clip, index) => (
                    <Series.Sequence
                      key={`clip-${index}`}
                      durationInFrames={Math.max(1, Math.round(clip.durationInFrames))}
                    >
                      <Video
                        src={videoUrl}
                        startFrom={Math.max(0, Math.round(clip.startFrame))}
                        muted={!!audioUrl}
                        playbackRate={playbackRate}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: isFullBleed ? 'cover' : 'contain',
                        }}
                      />
                    </Series.Sequence>
                  ))}
                </Series>
              ) : (
                <Video
                  src={videoUrl}
                  muted={!!audioUrl}
                  playbackRate={playbackRate}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: isFullBleed ? 'cover' : 'contain',
                  }}
                />
              )}
            </div>

            {/* Click Effects inside camera space so they zoom accurately with the screen */}
            {clickEffects?.map((effect) => (
              <Sequence key={effect.id} from={Math.max(0, Math.round(effect.frame))} durationInFrames={24}>
                <ClickEffectRenderer effect={effect} />
              </Sequence>
            ))}
          </div>
        </div>
      </AbsoluteFill>

      {/* Decoupled Webcam Bubble Layer */}
      {showWebcam && webcamTrack?.url && (
        <div style={webcamPosStyle}>
          <Video
            src={webcamTrack.url}
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        </div>
      )}

      {/* Overlays & Privacy Blur Layer */}
      {overlays.map((overlay) => (
        <Sequence
          key={overlay.id}
          from={Math.max(0, Math.round(overlay.startFrame))}
          durationInFrames={Math.max(1, Math.round(overlay.duration))}
        >
          <AnimatedOverlay overlay={overlay} />
        </Sequence>
      ))}

      {/* Word-Synced Captions Layer */}
      {captionStyle?.enabled && captionWindow.length > 0 && (
        <div
          style={{
            position: 'absolute',
            left: '8%',
            right: '8%',
            ...(captionStyle.position === 'top'
              ? { top: '6%' }
              : captionStyle.position === 'center'
                ? { top: '50%', transform: 'translateY(-50%)' }
                : { bottom: '6%' }),
            display: 'flex',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            zIndex: 35,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              background: 'rgba(11, 9, 12, 0.78)',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '18px',
              padding: '10px 22px',
              display: 'flex',
              gap: '10px',
              flexWrap: 'wrap',
              justifyContent: 'center',
              boxShadow: '0 16px 36px rgba(0,0,0,0.45)',
            }}
          >
            {captionWindow.map((word, idx) => {
              const isCurrent = frame >= word.startFrame && frame <= word.endFrame;
              return (
                <span
                  key={`${word.startFrame}-${idx}`}
                  style={{
                    fontSize: `${captionStyle.fontSize || 42}px`,
                    fontWeight: 800,
                    color: isCurrent ? '#FFFFFF' : 'rgba(255,255,255,0.68)',
                    background: isCurrent ? captionStyle.highlightColor || '#A52A3A' : 'transparent',
                    padding: isCurrent ? '2px 10px' : '2px 4px',
                    borderRadius: '10px',
                    transition: 'all 80ms ease-out',
                  }}
                >
                  {word.text}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Replacement / Enhanced Audio Layer */}
      {audioUrl && (
        <Sequence from={Math.max(0, audioStartFrame ?? 0)}>
          <Audio
            src={audioUrl}
            startFrom={Math.abs(Math.min(0, audioStartFrame ?? 0))}
            volume={props.audioProfile?.volume ?? 1}
          />
        </Sequence>
      )}

      {/* Background Music Bed (plays underneath voice without muting main video) */}
      {props.bgMusicUrl && (
        <Audio
          src={props.bgMusicUrl}
          volume={Math.max(0, Math.min(1, props.bgMusicVolume ?? 0.18))}
          loop
        />
      )}
    </AbsoluteFill>
  );
};
