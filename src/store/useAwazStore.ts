'use client';

import { create } from 'zustand';
import {
  authService,
  complaintsService,
  directoryService,
} from '@/services';
import {
  clearLocalConsentCache,
  readLocalConsentCache,
  VOICE_PRIVACY_CONSENT_TYPE,
  VOICE_PRIVACY_CONSENT_VERSION,
  writeLocalConsentCache,
} from '@/lib/consent';
import {
  clearGmailSession,
  GMAIL_TOKEN_TTL_MS,
  readGmailSession,
  saveGmailSession,
} from '@/lib/gmailSession';
import {
  getFirebaseConfigErrorMessage,
  isDemoModeEnabled,
  isFirebaseBrowserConfigured,
  isUseMocksEnabled,
} from '@/lib/firebaseClient';
import { apiFetch } from '@/services/apiClient';
import type { ChannelId } from '@/config/directory';
import {
  isAffirmative,
  isNegative,
  normalizeChannelIds,
  parseChannelPreferenceFromText,
} from '@/lib/confirmation';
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

export interface PendingConfirmationState {
  draftHash: string;
  channelIds: ChannelId[];
  confirmed: boolean;
  readbackCompleted: boolean;
  status: 'awaiting' | 'confirmed' | 'submitting' | 'completed';
}

export interface VoiceSubmissionResult {
  draftHash: string;
  channelIds: ChannelId[];
  emailStatus?: 'sent' | 'reconnect_needed' | 'failed';
  whatsappStatus?: 'opened' | 'tap_required' | 'failed';
  statuses: ComplaintStatusLabel[];
  complaint: ComplaintRecord | null;
  whatsappUrl: string | null;
  whatsappTruncated: boolean;
  gmailReconnectNeeded: boolean;
  offlineRetryPending: boolean;
  errorMessage?: string | null;
  reportSubject: string;
  reportBody: string;
  whatsappText: string;
}

export function computeComplaintDraftHash(fields: ComplaintFields): string {
  return JSON.stringify({
    category: fields.category ?? null,
    area: fields.area?.trim() ?? null,
    startedAt: fields.startedAt?.trim() ?? null,
    impact: fields.impact ?? null,
    consumerNumber: fields.consumerNumber?.trim() ?? null,
    summary: fields.summary?.trim() ?? null,
    hazardDetected: Boolean(fields.hazardDetected),
  });
}

function channelIdsToChoice(channelIds: readonly ChannelId[]): ChannelChoice {
  const norm = normalizeChannelIds(channelIds);
  if (norm.includes('ke_email') && norm.includes('ke_whatsapp')) return 'both';
  if (norm.includes('ke_whatsapp')) return 'whatsapp';
  return 'email';
}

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
let consentLoadPromise: Promise<boolean> | null = null;
let pendingConsentWriteUid: string | null = null;
let consentRetryTimer: ReturnType<typeof setTimeout> | null = null;
export function registerLiveSessionTeardown(fn: (() => void) | null) {
  activeSessionTeardown = fn;
}

interface AwazStoreState {
  // User & Auth (gmailAccessToken lives in memory + sessionStorage for max ~55 min)
  user: UserProfile | null;
  gmailAccessToken: string | null;
  gmailTokenExpiresAt: number | null;
  authInitialized: boolean;
  useMocks: boolean;
  firebaseConfigError: string | null;
  consentAccepted: boolean;
  consentLoadedForUid: string | null;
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
  micPromptShownThisSession: boolean;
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
  pendingConfirmation: PendingConfirmationState | null;
  voiceSubmissionResult: VoiceSubmissionResult | null;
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
  loadConsentStatus: (force?: boolean) => Promise<boolean>;
  recordConsentAcceptance: (saveTranscriptOptIn: boolean) => Promise<void>;
  setMicModalOpen: (val: boolean) => void;
  setMicPermission: (state: MicPermissionState) => void;
  setMicPromptShownThisSession: (shown: boolean) => void;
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
  setPendingConfirmation: (
    confirmation: PendingConfirmationState | null
  ) => void;
  updateConfirmationChannels: (channelIds: ChannelId[]) => void;
  markConfirmationReadbackComplete: () => void;
  processConfirmationUtterance: (
    text: string
  ) => 'confirmed' | 'cancelled' | 'channel_updated' | 'ignored';
  setVoiceSubmissionResult: (result: VoiceSubmissionResult | null) => void;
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
    patch: Partial<Pick<ComplaintRecord, 'userReference' | 'status' | 'statuses'>> & {
      markWhatsappOpened?: boolean;
      markUserSent?: boolean;
    }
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
  gmailTokenExpiresAt: null,
  authInitialized: false,
  useMocks: isUseMocksEnabled(),
  firebaseConfigError: getFirebaseConfigErrorMessage(),
  consentAccepted: false,
  consentLoadedForUid: null,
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
  micPromptShownThisSession: false,
  connectionState: 'connected',
  sessionActive: false,
  sessionSecondsElapsed: 0,
  sessionEndedModalOpen: false,

  transcript: [],
  fields: { ...EMPTY_FIELDS },
  recentlyUpdatedFields: [],
  hazardOverlayOpen: false,

  channelChoice: 'email',
  pendingConfirmation: null,
  voiceSubmissionResult: null,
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
      if (!user) {
        clearGmailSession();
      } else if (state.user?.uid && state.user.uid !== user.uid) {
        clearGmailSession(state.user.uid);
      }

      const sameUser = Boolean(user && state.user?.uid === user.uid);
      const cachedConsent = !sameUser && user ? readLocalConsentCache(user.uid) : false;
      const storedSession = user ? readGmailSession(user.uid) : null;

      let nextToken: string | null = null;
      let nextExpiresAt: number | null = null;

      if (user) {
        if (gmailAccessToken !== undefined) {
          nextToken = gmailAccessToken;
          if (gmailAccessToken) {
            nextExpiresAt =
              storedSession?.accessToken === gmailAccessToken
                ? storedSession.expiresAt
                : saveGmailSession(user.uid, gmailAccessToken);
          } else {
            clearGmailSession(user.uid);
          }
        } else if (sameUser) {
          const validInMemory =
            state.gmailAccessToken &&
            (!state.gmailTokenExpiresAt || Date.now() < state.gmailTokenExpiresAt - 30_000);
          if (validInMemory) {
            nextToken = state.gmailAccessToken;
            nextExpiresAt = state.gmailTokenExpiresAt;
          } else if (storedSession) {
            nextToken = storedSession.accessToken;
            nextExpiresAt = storedSession.expiresAt;
          } else {
            clearGmailSession(user.uid);
          }
        } else if (storedSession) {
          nextToken = storedSession.accessToken;
          nextExpiresAt = storedSession.expiresAt;
        }
      }

      return {
        user: user
          ? {
              ...user,
              gmailConnected: Boolean(nextToken),
            }
          : null,
        gmailAccessToken: nextToken,
        gmailTokenExpiresAt: nextExpiresAt,
        complaints: sameUser ? state.complaints : [],
        complaintsLoadedForUid: sameUser ? state.complaintsLoadedForUid : null,
        fields: sameUser ? state.fields : { ...EMPTY_FIELDS },
        transcript: sameUser ? state.transcript : [],
        latestResultRecord: sameUser ? state.latestResultRecord : null,
        latestStatuses: sameUser ? state.latestStatuses : [],
        pendingConfirmation: sameUser ? state.pendingConfirmation : null,
        voiceSubmissionResult: sameUser ? state.voiceSubmissionResult : null,
        lastWhatsappUrl: sameUser ? state.lastWhatsappUrl : null,
        whatsappPopupBlocked: sameUser ? state.whatsappPopupBlocked : false,
        consentAccepted: sameUser ? state.consentAccepted : cachedConsent,
        consentLoadedForUid: sameUser ? state.consentLoadedForUid : null,
        saveTranscriptOptIn: sameUser ? state.saveTranscriptOptIn : false,
      };
    }),

  signInWithGoogle: async (options) => {
    const previousUid = get().user?.uid;
    const profile = await authService.signInWithGoogle(options);
    if (previousUid && previousUid !== profile.uid) {
      clearGmailSession(previousUid);
    }
    const sameUser = previousUid === profile.uid;
    const cachedConsent = sameUser ? get().consentAccepted : readLocalConsentCache(profile.uid);
    const storedSession = readGmailSession(profile.uid);
    const prevState = get();
    const fallbackSameUserToken =
      sameUser &&
      prevState.gmailAccessToken &&
      (!prevState.gmailTokenExpiresAt || Date.now() < prevState.gmailTokenExpiresAt - 30_000)
        ? prevState.gmailAccessToken
        : null;
    const activeToken = storedSession?.accessToken ?? fallbackSameUserToken;
    const activeExpiresAt =
      storedSession?.expiresAt ??
      (activeToken ? prevState.gmailTokenExpiresAt ?? Date.now() + GMAIL_TOKEN_TTL_MS : null);

    set(() => ({
      user: {
        ...profile,
        gmailConnected: Boolean(activeToken || profile.gmailConnected),
      },
      gmailAccessToken: activeToken,
      gmailTokenExpiresAt: activeExpiresAt,
      ...(sameUser
        ? {}
        : {
            complaints: [],
            complaintsLoadedForUid: null,
            fields: { ...EMPTY_FIELDS },
            transcript: [],
            latestResultRecord: null,
            latestStatuses: [],
            pendingConfirmation: null,
            voiceSubmissionResult: null,
            lastWhatsappUrl: null,
            whatsappPopupBlocked: false,
            consentAccepted: cachedConsent,
            consentLoadedForUid: null,
            saveTranscriptOptIn: false,
          }),
    }));
    await get().loadComplaints(true);
    void get().loadConsentStatus(true);
    return {
      ...profile,
      gmailConnected: Boolean(activeToken || profile.gmailConnected),
    };
  },

  signOut: async () => {
    try {
      activeSessionTeardown?.();
    } catch {
      // ignore teardown errors
    }
    complaintsLoadPromise = null;
    consentLoadPromise = null;
    pendingConsentWriteUid = null;
    if (consentRetryTimer) {
      clearTimeout(consentRetryTimer);
      consentRetryTimer = null;
    }
    clearGmailSession();
    await authService.signOut();
    set({
      user: null,
      gmailAccessToken: null,
      gmailTokenExpiresAt: null,
      consentAccepted: false,
      consentLoadedForUid: null,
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
      pendingConfirmation: null,
      voiceSubmissionResult: null,
      lastWhatsappUrl: null,
      whatsappPopupBlocked: false,
      micPromptShownThisSession: false,
    });
  },

  disconnectGmail: async () => {
    const current = get().user;
    clearGmailSession(current?.uid);
    await authService.disconnectGmail();
    set({
      gmailAccessToken: null,
      gmailTokenExpiresAt: null,
      user: current ? { ...current, gmailConnected: false } : null,
    });
  },

  connectGmail: async (options) => {
    const res = await authService.connectGmail(options);
    const current = get().user;
    if (current && res.connected && res.accessToken) {
      const expiresAt = saveGmailSession(current.uid, res.accessToken);
      set({
        gmailAccessToken: res.accessToken,
        gmailTokenExpiresAt: expiresAt,
        user: { ...current, gmailConnected: true },
      });
      return true;
    }
    return false;
  },

  setConsentAccepted: (consentAccepted) => set({ consentAccepted }),
  setSaveTranscriptOptIn: (saveTranscriptOptIn) => set({ saveTranscriptOptIn }),
  setConsentModalOpen: (consentModalOpen) => set({ consentModalOpen }),

  loadConsentStatus: async (force = false) => {
    const mocksEnabled = isUseMocksEnabled();
    const currentUser = get().user;
    const uid = currentUser?.uid || (mocksEnabled ? 'demo-user-karachi-01' : '');
    if (!uid) return false;

    if (mocksEnabled) {
      const accepted = get().consentAccepted || readLocalConsentCache(uid);
      if (accepted) {
        set({ consentAccepted: true, consentLoadedForUid: uid });
      }
      return accepted;
    }

    if (!isFirebaseBrowserConfigured()) {
      return get().consentAccepted;
    }

    if (!force && get().consentLoadedForUid === uid) {
      return get().consentAccepted;
    }

    const cached = readLocalConsentCache(uid);
    if (cached && !get().consentAccepted) {
      set({ consentAccepted: true });
    }

    if (consentLoadPromise) {
      return consentLoadPromise;
    }

    consentLoadPromise = (async () => {
      try {
        const res = await apiFetch<{
          accepted?: boolean;
          version?: string;
          saveTranscriptOptIn?: boolean;
        }>('/api/consents', { method: 'GET' });

        // Ignore stale response if user signed out or switched account mid-flight
        if (get().user?.uid !== uid) {
          return false;
        }

        if (res.accepted) {
          writeLocalConsentCache(uid);
          set({
            consentAccepted: true,
            consentLoadedForUid: uid,
            saveTranscriptOptIn: Boolean(res.saveTranscriptOptIn),
          });
          return true;
        }

        if (pendingConsentWriteUid === uid) {
          return true;
        }

        clearLocalConsentCache(uid);
        set({
          consentAccepted: false,
          consentLoadedForUid: uid,
          saveTranscriptOptIn: false,
        });
        return false;
      } catch {
        return get().consentAccepted || readLocalConsentCache(uid);
      } finally {
        consentLoadPromise = null;
      }
    })();

    return consentLoadPromise;
  },

  recordConsentAcceptance: async (saveTranscriptOptIn) => {
    const mocksEnabled = isUseMocksEnabled();
    const uid = get().user?.uid || (mocksEnabled ? 'demo-user-karachi-01' : '');

    if (uid) {
      writeLocalConsentCache(uid);
    }
    set({
      consentAccepted: true,
      consentLoadedForUid: uid || null,
      saveTranscriptOptIn,
    });

    if (mocksEnabled || !uid || !isFirebaseBrowserConfigured()) {
      return;
    }

    const sendWrite = async () => {
      await apiFetch('/api/consents', {
        method: 'POST',
        body: JSON.stringify({
          type: VOICE_PRIVACY_CONSENT_TYPE,
          version: VOICE_PRIVACY_CONSENT_VERSION,
          saveTranscriptOptIn,
        }),
      });
    };

    pendingConsentWriteUid = uid;
    try {
      await sendWrite();
      if (pendingConsentWriteUid === uid) {
        pendingConsentWriteUid = null;
      }
    } catch {
      // Do not block the user; retry silently in background if still signed into the same account
      if (consentRetryTimer) {
        clearTimeout(consentRetryTimer);
      }
      const attemptRetry = (attempt: number) => {
        if (get().user?.uid !== uid || attempt > 3) {
          if (pendingConsentWriteUid === uid) pendingConsentWriteUid = null;
          return;
        }
        const delayMs = attempt === 1 ? 4000 : attempt === 2 ? 15000 : 40000;
        consentRetryTimer = setTimeout(() => {
          if (get().user?.uid !== uid) return;
          sendWrite()
            .then(() => {
              if (pendingConsentWriteUid === uid) {
                pendingConsentWriteUid = null;
              }
            })
            .catch(() => {
              attemptRetry(attempt + 1);
            });
        }, delayMs);
      };
      attemptRetry(1);
    }
  },

  setMicModalOpen: (micModalOpen) => set({ micModalOpen }),
  setMicPermission: (micPermission) => set({ micPermission }),
  setMicPromptShownThisSession: (micPromptShownThisSession) =>
    set({ micPromptShownThisSession }),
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
    set((state) => {
      const nextFields = { ...state.fields, ...patch };
      const nextHash = computeComplaintDraftHash(nextFields);
      const hazardActive = Boolean(nextFields.hazardDetected);
      const draftChanged =
        state.pendingConfirmation && state.pendingConfirmation.draftHash !== nextHash;
      const shouldResetConfirmation =
        hazardActive ||
        (draftChanged && state.pendingConfirmation?.status !== 'submitting');
      const resultStale =
        hazardActive ||
        Boolean(
          state.voiceSubmissionResult &&
            state.voiceSubmissionResult.draftHash !== nextHash &&
            state.pendingConfirmation?.status !== 'submitting'
        );
      return {
        fields: nextFields,
        recentlyUpdatedFields: updatedKeys,
        pendingConfirmation: shouldResetConfirmation ? null : state.pendingConfirmation,
        voiceSubmissionResult: resultStale ? null : state.voiceSubmissionResult,
      };
    });
    setTimeout(() => {
      set((state) => ({
        recentlyUpdatedFields: state.recentlyUpdatedFields.filter(
          (k) => !updatedKeys.includes(k)
        ),
      }));
    }, 1200);
  },

  clearFields: () =>
    set({
      fields: { ...EMPTY_FIELDS },
      recentlyUpdatedFields: [],
      pendingConfirmation: null,
      voiceSubmissionResult: null,
    }),

  setHazardOverlayOpen: (hazardOverlayOpen) =>
    set((state) => ({
      hazardOverlayOpen,
      pendingConfirmation: hazardOverlayOpen ? null : state.pendingConfirmation,
      orbState: hazardOverlayOpen ? 'hazard' : state.orbState === 'hazard' ? 'idle' : state.orbState,
    })),

  setChannelChoice: (channelChoice) => set({ channelChoice }),

  setPendingConfirmation: (pendingConfirmation) =>
    set((state) => ({
      pendingConfirmation,
      channelChoice: pendingConfirmation
        ? channelIdsToChoice(pendingConfirmation.channelIds)
        : state.channelChoice,
    })),

  updateConfirmationChannels: (channelIds) =>
    set((state) => {
      const norm = normalizeChannelIds(channelIds);
      return {
        channelChoice: channelIdsToChoice(norm),
        pendingConfirmation: state.pendingConfirmation
          ? {
              ...state.pendingConfirmation,
              channelIds: norm,
            }
          : null,
      };
    }),

  markConfirmationReadbackComplete: () =>
    set((state) => ({
      pendingConfirmation: state.pendingConfirmation
        ? { ...state.pendingConfirmation, readbackCompleted: true }
        : null,
    })),

  processConfirmationUtterance: (text) => {
    const state = get();
    const pending = state.pendingConfirmation;
    if (!pending || pending.status !== 'awaiting') {
      return 'ignored';
    }
    if (state.fields.hazardDetected || state.hazardOverlayOpen) {
      set({ pendingConfirmation: null });
      return 'cancelled';
    }
    if (isNegative(text)) {
      set({ pendingConfirmation: null });
      return 'cancelled';
    }

    const requestedChannels = parseChannelPreferenceFromText(text);
    const nextChannels = requestedChannels ?? pending.channelIds;
    const channelUpdated = Boolean(requestedChannels);

    if (!pending.readbackCompleted) {
      if (channelUpdated) {
        set({
          channelChoice: channelIdsToChoice(nextChannels),
          pendingConfirmation: { ...pending, channelIds: nextChannels },
        });
        return 'channel_updated';
      }
      return 'ignored';
    }

    if (isAffirmative(text)) {
      set({
        channelChoice: channelIdsToChoice(nextChannels),
        pendingConfirmation: {
          ...pending,
          channelIds: nextChannels,
          confirmed: true,
          status: 'confirmed',
        },
      });
      return 'confirmed';
    }

    if (channelUpdated) {
      set({
        channelChoice: channelIdsToChoice(nextChannels),
        pendingConfirmation: { ...pending, channelIds: nextChannels },
      });
      return 'channel_updated';
    }

    return 'ignored';
  },

  setVoiceSubmissionResult: (voiceSubmissionResult) => set({ voiceSubmissionResult }),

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
    clearLocalConsentCache(uid);
    pendingConsentWriteUid = null;
    if (consentRetryTimer) {
      clearTimeout(consentRetryTimer);
      consentRetryTimer = null;
    }
    set({
      complaints: [],
      transcript: [],
      fields: { ...EMPTY_FIELDS },
      latestResultRecord: null,
      latestStatuses: [],
      pendingConfirmation: null,
      voiceSubmissionResult: null,
      lastWhatsappUrl: null,
      whatsappPopupBlocked: false,
      consentAccepted: false,
      consentLoadedForUid: null,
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
