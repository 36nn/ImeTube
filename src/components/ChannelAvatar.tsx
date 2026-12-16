'use client';

import React from 'react';

interface ChannelAvatarProps {
  name: string;
  avatarColor: string;
  avatarUrl?: string | null;
  className?: string;
}

export function ChannelAvatar({
  name,
  avatarColor,
  avatarUrl,
  className = 'h-9 w-9 text-sm',
}: ChannelAvatarProps) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${className}`}
      style={{ backgroundColor: avatarColor }}
    >
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}
