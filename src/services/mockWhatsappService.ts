import type { IWhatsappService } from './interfaces';

export const mockWhatsappService: IWhatsappService = {
  buildClickToChatUrl({ text }) {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  },

  async openWhatsApp({ channelId, text }) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const url = this.buildClickToChatUrl({ channelId, text });
    return {
      url,
      status: 'WhatsApp opened',
    };
  },
};
