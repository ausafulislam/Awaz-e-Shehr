'use client';

import { create } from 'zustand';
import {
  authService,
  complaintsService,
  directoryService,
} from '@/services';
import {
  getFirebaseConfigErrorMessage,
  isDemoModeEnabled,
  isFirebaseBrowserConfigured,
  isUseMocksEnabled,
} from '@/lib/firebaseClient';
import type {
  ChannelChoice,
  ComplaintFields,
  ComplaintRecord,
  ComplaintStatusLabel,
  ConnectionState,
  Language,
  MicPermissionState,
  OrbState,
  ToastMessage,
  TranscriptMessage,
  UserProfile,
} from '@/types/awaz';

const EMPTY_FIELDS: ComplaintFields = {
  category: null,
  categoryConfidence: null,
  area: null,
  startedAt: null,
  impact: null,
  consumerNumber: null,
  hazardDetected: false,
  hazardNote: null,
  summary: null,
};

let activeSessionTeardown: (() => void) | null = null;
let complaintsLoadPromise: Promise<void> | null = null;
export function registerLiveSessionTeardown(fn: (() => void) | null) {
  activeSessionTeardown = fn;
}

interface AwazStoreState {
  // User & Auth (gmailAccessToken is in-memory ONLY, never persisted)
  user: UserProfile | null;
  gmailAccessToken: string | null;
  authInitialized: boolean;
  useMocks: boolean;
  firebaseConfigError: string | null;
  consentAccepted: boolean;
  saveTranscriptOptIn: boolean;
  demoMode: boolean;

  // Language & Accessibility
  language: Language;
  reduceMotion: boolean;

  // Voice & Orb State
  orbState: OrbState;
  audioLevel: number;
  frequencyData: number[];
  isMuted: boolean;
  textMode: boolean;
  micPermission: MicPermissionState;
  connectionState: ConnectionState;
  sessionActive: boolean;
  sessionSecondsElapsed: number;
  sessionEndedModalOpen: boolean;

  // Transcript & Intake
  transcript: TranscriptMessage[];
  fields: ComplaintFields;
  recentlyUpdatedFields: (keyof ComplaintFields)[];
  hazardOverlayOpen: boolean;

  // Review & Result
  channelChoice: ChannelChoice;
  latestResultRecord: ComplaintRecord | null;
  latestStatuses: ComplaintStatusLabel[];
  lastWhatsappUrl: string | null;
  whatsappPopupBlocked: boolean;

  // Complaints History
  complaints: ComplaintRecord[];
  complaintsLoading: boolean;
  complaintsLoadedForUid: string | null;

  // UI Chrome & Overlays
  consentModalOpen: boolean;
  micModalOpen: boolean;
  demoControlsOpen: boolean;
  isOffline: boolean;
  serviceUnavailable: boolean;
  pwaHintDismissed: boolean;
  toasts: ToastMessage[];

  // Actions
  setLanguage: (lang: Language) => void;
  setReduceMotion: (val: boolean) => void;
  setUserSession: (user: UserProfile | null, gmailAccessToken?: string | null) => void;
  setAuthInitialized: (ready: boolean) => void;
  setFirebaseConfigError: (err: string | null) => void;
  signInWithGoogle: (options?: { useRedirect?: boolean }) => Promise<UserProfile>;
  signOut: () => Promise<void>;
  disconnectGmail: () => Promise<void>;
  connectGmail: (options?: { useRedirect?: boolean }) => Promise<boolean>;
  setConsentAccepted: (val: boolean) => void;
  setSaveTranscriptOptIn: (val: boolean) => void;
  setConsentModalOpen: (val: boolean) => void;
  setMicModalOpen: (val: boolean) => void;
  setMicPermission: (state: MicPermissionState) => void;
  setOrbState: (state: OrbState) => void;
  setAudioTelemetry: (level: number, freq?: number[]) => void;
  setIsMuted: (muted: boolean) => void;
  setTextMode: (textMode: boolean) => void;
  setConnectionState: (state: ConnectionState) => void;
  setSessionActive: (active: boolean) => void;
  tickSessionTimer: () => void;
  resetSessionTimer: () => void;
  setSessionEndedModalOpen: (open: boolean) => void;

  addTranscriptMessage: (msg: Omit<TranscriptMessage, 'id' | 'timestamp'>) => string;
  updateTranscriptMessage: (id: string, patch: Partial<TranscriptMessage>) => void;
  clearTranscript: () => void;

  updateFields: (patch: Partial<ComplaintFields>) => void;
  clearFields: () => void;
  setHazardOverlayOpen: (open: boolean) => void;

  setChannelChoice: (choice: ChannelChoice) => void;
  setLatestResult: (
    record: ComplaintRecord,
    statuses: ComplaintStatusLabel[],
    whatsappUrl?: string | null
  ) => void;
  upsertComplaintResult: (record: ComplaintRecord, whatsappUrl?: string | null) => void;
  setLastWhatsappUrl: (url: string | null) => void;
  setWhatsappPopupBlocked: (blocked: boolean) => void;

  loadComplaints: (force?: boolean) => Promise<void>;
  saveNewComplaint: (
    payload: Omit<ComplaintRecord, 'id' | 'uid' | 'createdAt' | 'updatedAt'> & {
      consumerNumber?: string | null;
      saveTranscriptOptIn?: boolean;
      transcript?: Pick<TranscriptMessage, 'sender' | 'text' | 'isUrdu' | 'timestamp'>[];
    }
  ) => Promise<ComplaintRecord>;
  updateComplaintRecord: (
    id: string,
    patch: Partial<Pick<ComplaintRecord, 'userReference' | 'status' | 'statuses'>>
  ) => Promise<void>;
  deleteComplaintRecord: (id: string) => Promise<void>;
  deleteAllUserData: () => Promise<void>;

  setDemoControlsOpen: (open: boolean) => void;
  setIsOffline: (offline: boolean) => void;
  setServiceUnavailable: (unavailable: boolean) => void;
  dismissPwaHint: () => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;
}

export const useAwazStore = create<AwazStoreState>((set, get) => ({
  user: null,
  gmailAccessToken: null,
  authInitialized: false,
  useMocks: isUseMocksEnabled(),
  firebaseConfigError: getFirebaseConfigErrorMessage(),
  consentAccepted: false,
  saveTranscriptOptIn: false,
  demoMode: isDemoModeEnabled(),

  language: 'en',
  reduceMotion: false,

  orbState: 'idle',
  audioLevel: 0,
  frequencyData: new Array(40).fill(0),
  isMuted: false,
  textMode: false,
  micPermission: 'prompt',
  connectionState: 'connected',
  sessionActive: false,
  sessionSecondsElapsed: 0,
  sessionEndedModalOpen: false,

  transcript: [],
  fields: { ...EMPTY_FIELDS },
  recentlyUpdatedFields: [],
  hazardOverlayOpen: false,

  channelChoice: 'email',
  latestResultRecord: null,
  latestStatuses: [],
  lastWhatsappUrl: null,
  whatsappPopupBlocked: false,

  complaints: [],
  complaintsLoading: false,
  complaintsLoadedForUid: null,

  consentModalOpen: false,
  micModalOpen: false,
  demoControlsOpen: false,
  isOffline: false,
  serviceUnavailable: false,
  pwaHintDismissed: false,
  toasts: [],

  setLanguage: (language) => set({ language }),
  setReduceMotion: (reduceMotion) => set({ reduceMotion }),
  setAuthInitialized: (authInitialized) => set({ authInitialized }),
  setFirebaseConfigError: (firebaseConfigError) => set({ firebaseConfigError }),

  setUserSession: (user, gmailAccessToken) =>
    set((state) => {
      const sameUser = Boolean(user && state.user?.uid === user.uid);
      return {
        user: user
          ? {
              ...user,
              gmailConnected: Boolean(
                gmailAccessToken ?? (sameUser ? state.gmailAccessToken : null)
              ),
            }
          : null,
        gmailAccessToken:
          gmailAccessToken !== undefined
            ? gmailAccessToken
            : sameUser
            ? state.gmailAccessToken
            : null,
        complaints: sameUser ? state.complaints : [],
        complaintsLoadedForUid: sameUser ? state.complaintsLoadedForUid : null,
        fields: sameUser ? state.fields : { ...EMPTY_FIELDS },
        transcript: sameUser ? state.transcript : [],
        latestResultRecord: sameUser ? state.latestResultRecord : null,
        latestStatuses: sameUser ? state.latestStatuses : [],
        lastWhatsappUrl: sameUser ? state.lastWhatsappUrl : null,
        whatsappPopupBlocked: sameUser ? state.whatsappPopupBlocked : false,
        consentAccepted: sameUser ? state.consentAccepted : false,
        saveTranscriptOptIn: sameUser ? state.saveTranscriptOptIn : false,
      };
    }),

  signInWithGoogle: async (options) => {
    const previousUid = get().user?.uid;
    const profile = await authService.signInWithGoogle(options);
    const sameUser = previousUid === profile.uid;
    set((state) => ({
      user: profile,
      gmailAccessToken: sameUser ? state.gmailAccessToken : null,
      ...(sameUser
        ? {}
        : {
            complaints: [],
            complaintsLoadedForUid: null,
            fields: { ...EMPTY_FIELDS },
            transcript: [],
            latestResultRecord: null,
            latestStatuses: [],
            lastWhatsappUrl: null,
            whatsappPopupBlocked: false,
            consentAccepted: false,
            saveTranscriptOptIn: false,
          }),
    }));
    await get().loadComplaints(true);
    return profile;
  },

  signOut: async () => {
    try {
      activeSessionTeardown?.();
    } catch {
      // ignore teardown errors
    }
    complaintsLoadPromise = null;
    await authService.signOut();
    set({
      user: null,
      gmailAccessToken: null,
      consentAccepted: false,
      saveTranscriptOptIn: false,
      complaints: [],
      complaintsLoading: false,
      complaintsLoadedForUid: null,
      transcript: [],
      fields: { ...EMPTY_FIELDS },
      sessionActive: false,
      sessionSecondsElapsed: 0,
      orbState: 'idle',
      audioLevel: 0,
      frequencyData: new Array(40).fill(0),
      latestResultRecord: null,
      latestStatuses: [],
      lastWhatsappUrl: null,
      whatsappPopupBlocked: false,
    });
  },

  disconnectGmail: async () => {
    await authService.disconnectGmail();
    const current = get().user;
    set({
      gmailAccessToken: null,
      user: current ? { ...current, gmailConnected: false } : null,
    });
  },

  connectGmail: async (options) => {
    const res = await authService.connectGmail(options);
    const current = get().user;
    if (current && res.connected && res.accessToken) {
      set({
        gmailAccessToken: res.accessToken,
        user: { ...current, gmailConnected: true },
      });
      return true;
    }
    return false;
  },

  setConsentAccepted: (consentAccepted) => set({ consentAccepted }),
  setSaveTranscriptOptIn: (saveTranscriptOptIn) => set({ saveTranscriptOptIn }),
  setConsentModalOpen: (consentModalOpen) => set({ consentModalOpen }),
  setMicModalOpen: (micModalOpen) => set({ micModalOpen }),
  setMicPermission: (micPermission) => set({ micPermission }),
  setOrbState: (orbState) => set({ orbState }),
  setAudioTelemetry: (audioLevel, freq) =>
    set((state) => ({
      audioLevel,
      frequencyData: freq ?? state.frequencyData,
    })),
  setIsMuted: (isMuted) =>
    set({
      isMuted,
      orbState: isMuted ? 'muted' : 'listening',
    }),
  setTextMode: (textMode) => set({ textMode }),
  setConnectionState: (connectionState) => set({ connectionState }),
  setSessionActive: (sessionActive) => set({ sessionActive }),

  tickSessionTimer: () => {
    const next = get().sessionSecondsElapsed + 1;
    if (next >= 300) {
      try {
        activeSessionTeardown?.();
      } catch {
        // ignore
      }
      set({
        sessionSecondsElapsed: 300,
        sessionActive: false,
        orbState: 'idle',
        sessionEndedModalOpen: true,
      });
    } else {
      set({ sessionSecondsElapsed: next });
    }
  },

  resetSessionTimer: () => set({ sessionSecondsElapsed: 0, sessionEndedModalOpen: false }),
  setSessionEndedModalOpen: (sessionEndedModalOpen) => set({ sessionEndedModalOpen }),

  addTranscriptMessage: (msg) => {
    const id = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: TranscriptMessage = {
      ...msg,
      id,
      timestamp: new Date().toISOString(),
    };
    set((state) => ({ transcript: [...state.transcript, entry] }));
    return id;
  },

  updateTranscriptMessage: (id, patch) => {
    set((state) => ({
      transcript: state.transcript.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  },

  clearTranscript: () => set({ transcript: [] }),

  updateFields: (patch) => {
    const updatedKeys = Object.keys(patch) as (keyof ComplaintFields)[];
    set((state) => ({
      fields: { ...state.fields, ...patch },
      recentlyUpdatedFields: updatedKeys,
    }));
    setTimeout(() => {
      set((state) => ({
        recentlyUpdatedFields: state.recentlyUpdatedFields.filter(
          (k) => !updatedKeys.includes(k)
        ),
      }));
    }, 1200);
  },

  clearFields: () => set({ fields: { ...EMPTY_FIELDS }, recentlyUpdatedFields: [] }),

  setHazardOverlayOpen: (hazardOverlayOpen) =>
    set((state) => ({
      hazardOverlayOpen,
      orbState: hazardOverlayOpen ? 'hazard' : state.orbState === 'hazard' ? 'idle' : state.orbState,
    })),

  setChannelChoice: (channelChoice) => set({ channelChoice }),

  setLatestResult: (latestResultRecord, latestStatuses, whatsappUrl) =>
    set({
      latestResultRecord,
      latestStatuses,
      lastWhatsappUrl: whatsappUrl !== undefined ? whatsappUrl : get().lastWhatsappUrl,
    }),

  upsertComplaintResult: (record, whatsappUrl) =>
    set((state) => {
      const exists = state.complaints.some((c) => c.id === record.id);
      const complaints = exists
        ? state.complaints.map((c) => (c.id === record.id ? record : c))
        : [record, ...state.complaints];
      return {
        complaints,
        latestResultRecord: record,
        latestStatuses: record.statuses,
        lastWhatsappUrl: whatsappUrl !== undefined ? whatsappUrl : state.lastWhatsappUrl,
      };
    }),

  setLastWhatsappUrl: (lastWhatsappUrl) => set({ lastWhatsappUrl }),
  setWhatsappPopupBlocked: (whatsappPopupBlocked) => set({ whatsappPopupBlocked }),

  loadComplaints: async (force = false) => {
    const currentUser = get().user;
    const mocksEnabled = isUseMocksEnabled();
    if (!mocksEnabled && (!currentUser || !isFirebaseBrowserConfigured())) {
      set({ complaints: [], complaintsLoading: false, complaintsLoadedForUid: null });
      return;
    }
    const uid = currentUser?.uid || (mocksEnabled ? 'demo-user-karachi-01' : '');
    if (!uid) {
      set({ complaints: [], complaintsLoading: false, complaintsLoadedForUid: null });
      return;
    }
    if (!force && get().complaintsLoadedForUid === uid) {
      return;
    }
    if (complaintsLoadPromise) {
      return complaintsLoadPromise;
    }

    set({ complaintsLoading: true });
    complaintsLoadPromise = (async () => {
      try {
        const items = await complaintsService.listComplaints(uid);
        set({
          complaints: items,
          complaintsLoading: false,
          complaintsLoadedForUid: uid,
        });
      } catch (err) {
        set({
          complaintsLoading: false,
          complaintsLoadedForUid: uid,
        });
        if (!mocksEnabled && err instanceof Error) {
          get().addToast({
            type: 'error',
            title: 'Could not load complaints',
            description: err.message,
          });
        }
      } finally {
        complaintsLoadPromise = null;
      }
    })();

    return complaintsLoadPromise;
  },

  saveNewComplaint: async (payload) => {
    const mocksEnabled = isUseMocksEnabled();
    const uid = get().user?.uid || (mocksEnabled ? 'demo-user-karachi-01' : '');
    if (!uid) {
      throw new Error('Please sign in with Google to save complaints.');
    }
    const created = await complaintsService.saveComplaint({ ...payload, uid });
    set((state) => ({
      complaints: [created, ...state.complaints],
      latestResultRecord: created,
      latestStatuses: created.statuses,
    }));
    return created;
  },

  updateComplaintRecord: async (id, patch) => {
    const updated = await complaintsService.updateComplaint(id, patch);
    if (!updated) return;
    set((state) => ({
      complaints: state.complaints.map((c) => (c.id === id ? updated : c)),
      latestResultRecord:
        state.latestResultRecord?.id === id ? updated : state.latestResultRecord,
      latestStatuses:
        state.latestResultRecord?.id === id ? updated.statuses : state.latestStatuses,
    }));
  },

  deleteComplaintRecord: async (id) => {
    await complaintsService.deleteComplaint(id);
    set((state) => ({
      complaints: state.complaints.filter((c) => c.id !== id),
    }));
  },

  deleteAllUserData: async () => {
    const mocksEnabled = isUseMocksEnabled();
    const uid = get().user?.uid || (mocksEnabled ? 'demo-user-karachi-01' : '');
    if (!uid) {
      throw new Error('Please sign in with Google first.');
    }
    await complaintsService.deleteAllForUser(uid);
    set({
      complaints: [],
      transcript: [],
      fields: { ...EMPTY_FIELDS },
      latestResultRecord: null,
      latestStatuses: [],
      lastWhatsappUrl: null,
      consentAccepted: false,
      saveTranscriptOptIn: false,
    });
  },

  setDemoControlsOpen: (demoControlsOpen) => set({ demoControlsOpen }),
  setIsOffline: (isOffline) =>
    set((state) => ({
      isOffline,
      connectionState: isOffline ? 'offline' : 'connected',
      orbState: isOffline ? 'error' : state.orbState === 'error' ? 'idle' : state.orbState,
    })),
  setServiceUnavailable: (serviceUnavailable) =>
    set({
      serviceUnavailable,
      connectionState: serviceUnavailable ? 'unavailable' : 'connected',
    }),
  dismissPwaHint: () => set({ pwaHintDismissed: true }),

  addToast: (toast) => {
    const id = `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 4500);
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

export function getChannelDestinationInfo(channelId: 'ke_email' | 'ke_whatsapp', language: Language) {
  const dest = directoryService.getChannelDestination(channelId);
  return {
    label: language === 'ur' ? dest.labelUr : dest.label,
    description: dest.description,
  };
}
