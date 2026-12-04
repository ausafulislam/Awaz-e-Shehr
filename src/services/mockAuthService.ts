import type { UserProfile } from '@/types/awaz';
import type { IAuthService } from './interfaces';

const DEMO_USER: UserProfile = {
  uid: 'demo-user-karachi-01',
  displayName: 'Zara Khan',
  email: 'zara.khan@gmail.com',
  initials: 'ZK',
  photoURL: null,
  gmailConnected: false,
};

export const mockAuthService: IAuthService = {
  async signInWithGoogle(): Promise<UserProfile> {
    await new Promise((resolve) => setTimeout(resolve, 450));
    return { ...DEMO_USER };
  },

  async signOut(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 150));
  },

  async disconnectGmail(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 200));
  },

  async connectGmail(): Promise<{ connected: boolean; accessToken: string | null }> {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return { connected: true, accessToken: 'mock-gmail-access-token' };
  },
};
