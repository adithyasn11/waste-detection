'use client';

import { useEffect, useCallback } from 'react';

interface ImageViewerProps {
  images: string[];
  index: number;            // currently shown index
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  title?: string;
}

export default function ImageViewer({ images, index, onClose, onPrev, onNext, title }: ImageViewerProps) {
  const total = images.length;

  const handleKey = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'ArrowLeft')  onPrev();
    if (e.key === 'ArrowRight') onNext();
  }, [onClose, onPrev, onNext]);

  useEffect(() => {
    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [handleKey]);

  if (!images[index]) return null;

  const btnBase: React.CSSProperties = {
    position: 'absolute', top: '50%', transform: 'translateY(-50%)',
    width: 44, height: 44, borderRadius: '50%',
    border: '1px solid rgba(255,255,255,0.18)',
    background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)',
    color: '#fff', cursor: 'pointer', display: 'flex',
    alignItems: 'center', justifyContent: 'center', zIndex: 10,
    transition: 'background 0.15s',
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 2000,
        background: 'rgba(0,0,0,0.92)', backdropFilter: 'blur(8px)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      {/* Top bar */}
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'absolute', top: 0, left: 0, right: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 20px',
          background: 'linear-gradient(to bottom,rgba(0,0,0,0.7),transparent)',
        }}
      >
        <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.75)', fontWeight: 600 }}>
          {title && <span style={{ marginRight: 10, color: '#fff' }}>{title}</span>}
          {total > 1 && <span style={{ color: 'rgba(255,255,255,0.5)' }}>{index + 1} / {total}</span>}
        </div>
        <button
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)',
            borderRadius: '50%', width: 36, height: 36, cursor: 'pointer',
            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Image */}
      <div
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: '90vw', maxHeight: '82vh',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative',
        }}
      >
        <img
          key={images[index]}
          src={images[index]}
          alt={`Image ${index + 1}`}
          style={{
            maxWidth: '100%', maxHeight: '82vh',
            objectFit: 'contain', borderRadius: 8,
            boxShadow: '0 8px 48px rgba(0,0,0,0.6)',
            display: 'block',
          }}
        />

        {/* Prev */}
        {total > 1 && (
          <button
            onClick={e => { e.stopPropagation(); onPrev(); }}
            style={{ ...btnBase, left: -58 }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(0,0,0,0.8)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(0,0,0,0.55)')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        )}

        {/* Next */}
        {total > 1 && (
          <button
            onClick={e => { e.stopPropagation(); onNext(); }}
            style={{ ...btnBase, right: -58 }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(0,0,0,0.8)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(0,0,0,0.55)')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        )}
      </div>

      {/* Dot indicators */}
      {total > 1 && (
        <div
          onClick={e => e.stopPropagation()}
          style={{ display: 'flex', gap: 6, marginTop: 20, position: 'absolute', bottom: 24 }}
        >
          {images.map((_, i) => (
            <button
              key={i}
              onClick={() => { if (i < index) onPrev(); else if (i > index) onNext(); }}
              style={{
                width: i === index ? 22 : 7, height: 7,
                borderRadius: 4, border: 'none', cursor: 'pointer',
                background: i === index ? '#c8a96e' : 'rgba(255,255,255,0.3)',
                transition: 'all 0.2s', padding: 0,
              }}
            />
          ))}
        </div>
      )}

      {/* Keyboard hint */}
      {total > 1 && (
        <div style={{
          position: 'absolute', bottom: 56, left: '50%', transform: 'translateX(-50%)',
          fontSize: '0.65rem', color: 'rgba(255,255,255,0.25)', whiteSpace: 'nowrap',
        }}>
          ← → arrow keys to navigate · Esc to close
        </div>
      )}
    </div>
  );
}
