'use client';

import {
  PUBLIC_DIRECTORY_CHANNELS,
  type ChannelId,
  type DirectoryEntry,
} from '@/config/directory';
import { isFirebaseBrowserConfigured } from '@/lib/firebaseClient';
import type { Language } from '@/types/awaz';
import { apiFetch } from './apiClient';
import type { IDirectoryService } from './interfaces';

export const realDirectoryService: IDirectoryService = {
  async lookupChannel(): Promise<DirectoryEntry[]> {
    if (!isFirebaseBrowserConfigured()) {
      return [PUBLIC_DIRECTORY_CHANNELS.ke_email, PUBLIC_DIRECTORY_CHANNELS.ke_whatsapp];
    }
    try {
      const data = await apiFetch<{ channels: DirectoryEntry[] }>('/api/directory', {
        method: 'GET',
      });
      return data.channels;
    } catch {
      return [PUBLIC_DIRECTORY_CHANNELS.ke_email, PUBLIC_DIRECTORY_CHANNELS.ke_whatsapp];
    }
  },

  getChannelLabel(channelId: ChannelId, language: Language = 'en'): string {
    const entry = PUBLIC_DIRECTORY_CHANNELS[channelId];
    return language === 'ur' ? entry.labelUr : entry.label;
  },

  getChannelDestination(channelId: ChannelId): DirectoryEntry {
    return PUBLIC_DIRECTORY_CHANNELS[channelId];
  },
};
