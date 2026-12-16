'use client';

import React from 'react';
import { splitTextWithTimecodes } from '@/lib/timecodes';

interface TimecodeTextProps {
  text: string;
  onSeek?: (seconds: number) => void;
  className?: string;
}

export function TimecodeText({ text, onSeek, className }: TimecodeTextProps) {
  const segments = splitTextWithTimecodes(text);

  return (
    <span className={className}>
      {segments.map((seg, i) => {
        if (seg.type === 'timecode' && typeof seg.seconds === 'number') {
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSeek?.(seg.seconds!)}
              className="mx-0.5 inline rounded bg-[#ff3358]/15 px-1.5 py-0.5 font-mono text-[0.9em] font-medium text-[#ff6b86] transition hover:bg-[#ff3358]/30 hover:text-white"
            >
              {seg.value}
            </button>
          );
        }
        return <React.Fragment key={i}>{seg.value}</React.Fragment>;
      })}
    </span>
  );
}
