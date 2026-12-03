export type ChannelId = 'ke_email' | 'ke_whatsapp';

export interface PublicDirectoryChannel {
  id: ChannelId;
  label: string;
  labelUr: string;
  description: string;
}

/**
 * Browser-safe channel metadata.
 * Raw email addresses and phone numbers live strictly in src/lib/server/directory.ts.
 */
export const PUBLIC_DIRECTORY_CHANNELS: Record<ChannelId, PublicDirectoryChannel> = {
  ke_email: {
    id: 'ke_email',
    label: 'Complaint email',
    labelUr: 'شکایتی ای میل',
    description: 'Configured email reporting channel (sent from your Gmail after approval).',
  },
  ke_whatsapp: {
    id: 'ke_whatsapp',
    label: 'Complaint WhatsApp',
    labelUr: 'شکایتی واٹس ایپ',
    description: 'Configured WhatsApp click-to-chat reporting channel.',
  },
};

// Backwards-compatible alias for Phase 1 components reading labels only
export type DirectoryEntry = PublicDirectoryChannel;
export const CONTACT_DIRECTORY = PUBLIC_DIRECTORY_CHANNELS;
