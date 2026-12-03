import { CONTACT_DIRECTORY, type ChannelId, type DirectoryEntry } from '@/config/directory';
import type { Language } from '@/types/awaz';
import type { IDirectoryService } from './interfaces';

export const mockDirectoryService: IDirectoryService = {
  async lookupChannel(): Promise<DirectoryEntry[]> {
    // In demo build all categories route to the two fixed demo channels.
    return [CONTACT_DIRECTORY.ke_email, CONTACT_DIRECTORY.ke_whatsapp];
  },

  getChannelLabel(channelId: ChannelId, language: Language = 'en'): string {
    const entry = CONTACT_DIRECTORY[channelId];
    return language === 'ur' ? entry.labelUr : entry.label;
  },

  getChannelDestination(channelId: ChannelId): DirectoryEntry {
    return CONTACT_DIRECTORY[channelId];
  },
};
