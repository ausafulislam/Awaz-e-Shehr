export interface TranslationDictionary {
  appName: string;
  tagline: string;
  independentNotice: string;
  demoBanner: string;
  emergencyNote: string;
  nav: {
    home: string;
    voice: string;
    complaints: string;
    help: string;
    settings: string;
    signIn: string;
    signOut: string;
  };
  landing: {
    heroTitle: string;
    heroSubtitle: string;
    startVoice: string;
    typeInstead: string;
    howItWorksTitle: string;
    steps: {
      title: string;
      desc: string;
    }[];
    recentTitle: string;
    seeAll: string;
  };
  signin: {
    title: string;
    subtitle: string;
    continueGoogle: string;
    plainExplanation: string;
    weDoTitle: string;
    weDoList: string[];
    weDontTitle: string;
    weDontList: string[];
    cancelledError: string;
    previewCancelled: string;
  };
  consent: {
    title: string;
    subtitle: string;
    points: {
      title: string;
      desc: string;
    }[];
    saveTranscriptLabel: string;
    saveTranscriptDesc: string;
    agree: string;
    cancel: string;
  };
  mic: {
    preTitle: string;
    preDesc: string;
    allowBtn: string;
    useTextBtn: string;
    deniedTitle: string;
    deniedDesc: string;
    deniedSteps: string[];
    notFoundTitle: string;
    notFoundDesc: string;
    unsupportedTitle: string;
    unsupportedDesc: string;
    switchToText: string;
  };
  orbStates: {
    idle: string;
    connecting: string;
    listening: string;
    thinking: string;
    speaking: string;
    muted: string;
    error: string;
    hazard: string;
  };
  voice: {
    title: string;
    subtitle: string;
    back: string;
    mute: string;
    unmute: string;
    switchToKeyboard: string;
    switchToVoice: string;
    endCall: string;
    typePlaceholder: string;
    send: string;
    sessionCap: string;
    connectionLabels: {
      connected: string;
      connecting: string;
      reconnecting: string;
      offline: string;
      unavailable: string;
    };
    detailsTitle: string;
    viewDetails: string;
    proceedReview: string;
    retryVoice: string;
    micRevoked: string;
    fields: {
      category: string;
      area: string;
      started: string;
      impact: string;
      consumerNumber: string;
      hazard: string;
    };
    notProvided: string;
    edit: string;
    save: string;
    clearPrompt: string;
    categories: Record<string, string>;
    impacts: Record<string, string>;
  };
  safety: {
    badge: string;
    headline: string;
    subline: string;
    call118: string;
    pausedNote: string;
    rules: string[];
    dismissDemo: string;
    backHome: string;
  };
  review: {
    title: string;
    subtitle: string;
    summaryCardTitle: string;
    confidenceLabel: string;
    editFields: string;
    channelTitle: string;
    channels: {
      email: string;
      whatsapp: string;
      both: string;
    };
    recipientLabel: string;
    previewTabs: {
      email: string;
      whatsapp: string;
    };
    subjectLabel: string;
    confirmCheckbox: string;
    approveBtn: string;
    saveDraftBtn: string;
    approvalModalTitle: string;
    approvalModalEmailDesc: string;
    approvalModalWhatsAppDesc: string;
    approvalModalBothDesc: string;
    cancel: string;
    confirmSend: string;
    emptyTitle: string;
    emptyDesc: string;
    hazardBlocked: string;
    whatsappTruncated: string;
    validationArea: string;
    validationEmail: string;
    validationWhatsapp: string;
  };
  result: {
    title: string;
    subtitle: string;
    statusTitle: string;
    copyReport: string;
    copied: string;
    openWhatsappAgain: string;
    userSaysSentBtn: string;
    refLabel: string;
    refHelper: string;
    refPlaceholder: string;
    saveRefBtn: string;
    newComplaintBtn: string;
    viewComplaintsBtn: string;
    emptyTitle: string;
    emptyDesc: string;
    popupBlockedBanner: string;
  };
  complaints: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    filters: {
      all: string;
      outage: string;
      voltage: string;
      transformer: string;
      meter: string;
      billing: string;
    };
    emptyTitle: string;
    emptyDesc: string;
    startNew: string;
    detailsDrawerTitle: string;
    deleteBtn: string;
    deleteConfirmTitle: string;
    deleteConfirmDesc: string;
    cancel: string;
    confirmDelete: string;
    consumerMaskedLabel: string;
  };
  help: {
    title: string;
    subtitle: string;
    howItWorksTitle: string;
    howItWorksItems: string[];
    limitsTitle: string;
    limitsItems: string[];
    dataUseTitle: string;
    dataUseItems: string[];
    deleteDataBtn: string;
    deleteDataDesc: string;
  };
  settings: {
    title: string;
    languageTitle: string;
    englishLabel: string;
    urduLabel: string;
    accessibilityTitle: string;
    reduceMotionLabel: string;
    reduceMotionDesc: string;
    demoModeTitle: string;
    demoModeDesc: string;
    googleTitle: string;
    googleConnected: string;
    googleDisconnected: string;
    gmailScopeLabel: string;
    disconnectBtn: string;
    connectBtn: string;
    revokeNote: string;
    revokeLinkLabel: string;
    dataTitle: string;
    deleteAllBtn: string;
    signOutBtn: string;
  };
  system: {
    offlineBanner: string;
    sessionEndedTitle: string;
    sessionEndedDesc: string;
    reconnectBtn: string;
    unavailableTitle: string;
    unavailableDesc: string;
    useTextFallback: string;
    pwaTitle: string;
    pwaDesc: string;
    pwaInstallBtn: string;
    pwaUpdateTitle: string;
    pwaUpdateDesc: string;
    pwaUpdateBtn: string;
    pwaIosHint: string;
    pwaManualHint: string;
    dismiss: string;
  };
}

export const en: TranslationDictionary = {
  appName: 'Awaz-e-Shehr',
  tagline: 'Your voice. Your city. Your solution.',
  independentNotice: 'Independent AI complaint assistant. Not affiliated with or endorsed by K-Electric.',
  demoBanner: 'Demo mode — messages go to test demo contacts and not to K-Electric.',
  emergencyNote: 'In danger? Stay away and call 118',
  nav: {
    home: 'Home',
    voice: 'Voice',
    complaints: 'My Complaints',
    help: 'Help & Privacy',
    settings: 'Settings',
    signIn: 'Sign in',
    signOut: 'Sign out',
  },
  landing: {
    heroTitle: 'Your electricity problem. Sorted by voice.',
    heroSubtitle:
      'Speak naturally in Urdu or English. Awaz-e-Shehr collects only the missing details, prepares your structured complaint, and sends it only after your approval.',
    startVoice: 'Start voice complaint',
    typeInstead: 'Type instead',
    howItWorksTitle: 'How it works',
    steps: [
      {
        title: '1. Speak in Urdu or English',
        desc: 'Describe your outage, voltage issue, or fault naturally. No confusing forms to fill out.',
      },
      {
        title: '2. Review every detail',
        desc: 'Awaz-e-Shehr asks one short question at a time and shows the full summary before anything leaves.',
      },
      {
        title: '3. Approve & send',
        desc: 'Send directly from your own Gmail or open WhatsApp with the structured report ready.',
      },
    ],
    recentTitle: 'Recent activity',
    seeAll: 'See all',
  },
  signin: {
    title: 'Sign in with Google',
    subtitle: 'One quick sign-in so you can send approved complaints from your Gmail and keep a record.',
    continueGoogle: 'Continue with Google',
    plainExplanation:
      'Allows us to prepare drafts and send emails that you approve. We never read your inbox.',
    weDoTitle: 'What we do',
    weDoList: [
      'Identify your account to save your own complaint records',
      'Create Gmail drafts or send complaint emails only after you tap Approve',
      'Use a short-lived permission token that is never stored on a server',
    ],
    weDontTitle: 'What we never do',
    weDontList: [
      'Never read, scan, or access your inbox messages',
      'Never send any email or WhatsApp message without your tap on Approve',
      'Never ask for CNIC, card details, passwords, or OTP codes',
    ],
    cancelledError: 'Google sign-in was cancelled or could not be completed. Please try again.',
    previewCancelled: 'Preview cancelled sign-in state',
  },
  consent: {
    title: 'Before we start listening',
    subtitle: 'Clear rules on how your voice and complaint details are handled.',
    points: [
      {
        title: 'What goes to the AI',
        desc: 'Only your live voice or typed messages during this active session are processed to prepare your complaint.',
      },
      {
        title: 'What is saved',
        desc: 'Only the structured complaint summary and honest status labels are saved. Raw audio is never stored.',
      },
      {
        title: 'Approval before sending',
        desc: 'Nothing is ever emailed or opened in WhatsApp without your explicit tap on Approve and Send.',
      },
    ],
    saveTranscriptLabel: 'Save conversation transcript',
    saveTranscriptDesc: 'Optional (off by default). Saves the text transcript with your complaint history.',
    agree: 'Agree & continue',
    cancel: 'Cancel',
  },
  mic: {
    preTitle: 'Allow microphone access',
    preDesc:
      'Awaz-e-Shehr listens only while this voice session is active. No audio is recorded or saved.',
    allowBtn: 'Allow microphone & start',
    useTextBtn: 'Type instead',
    deniedTitle: 'Microphone access is blocked',
    deniedDesc: 'Your browser denied microphone access. You can re-enable it or continue by typing.',
    deniedSteps: [
      'Click the lock or tune icon in your browser address bar.',
      'Set Microphone permission to Allow for this site.',
      'Reload the page or switch to Text Mode right away.',
    ],
    notFoundTitle: 'No microphone found',
    notFoundDesc: 'We could not detect a microphone on this device. Switch to text mode to describe your issue.',
    unsupportedTitle: 'Browser voice input unavailable',
    unsupportedDesc:
      'Your current browser does not support live microphone capture. You can use Chrome/Edge or continue in text mode.',
    switchToText: 'Use text instead',
  },
  orbStates: {
    idle: 'Ready to start',
    connecting: 'Connecting',
    listening: 'Listening',
    thinking: 'Thinking',
    speaking: 'Speaking',
    muted: 'Muted',
    error: 'Connection issue',
    hazard: 'Safety Alert',
  },
  voice: {
    title: 'Live Voice Assistant',
    subtitle: 'Speak in Urdu, Roman Urdu, or English',
    back: 'Back',
    mute: 'Mute',
    unmute: 'Unmute',
    switchToKeyboard: 'Type instead',
    switchToVoice: 'Switch to voice',
    endCall: 'End session',
    typePlaceholder: 'Type your electricity issue in Urdu or English...',
    send: 'Send',
    sessionCap: '5:00 cap',
    connectionLabels: {
      connected: 'Connected',
      connecting: 'Connecting...',
      reconnecting: 'Reconnecting...',
      offline: 'Offline',
      unavailable: 'Service unavailable',
    },
    detailsTitle: 'Complaint Details',
    viewDetails: 'Details',
    proceedReview: 'Review & approve',
    retryVoice: 'Retry voice',
    micRevoked: 'Microphone disconnected. Switched to text mode.',
    fields: {
      category: 'Category',
      area: 'Area',
      started: 'Started',
      impact: 'Impact',
      consumerNumber: 'Consumer number (optional)',
      hazard: 'Hazard',
    },
    notProvided: 'Not provided',
    edit: 'Edit',
    save: 'Save',
    clearPrompt: 'Try saying: "Hamare area mein kal raat se light nahi hai"',
    categories: {
      power_outage: 'Power outage',
      voltage_problem: 'Voltage problem',
      transformer_feeder: 'Transformer / Feeder problem',
      broken_wire: 'Broken or hanging wire',
      meter_complaint: 'Meter complaint',
      billing_complaint: 'Billing complaint',
      connection_inquiry: 'Connection inquiry',
    },
    impacts: {
      single_home: 'One home only',
      multiple_homes: 'Multiple homes',
      whole_street: 'Whole street / block',
      unknown: 'Not sure',
    },
  },
  safety: {
    badge: 'Electrical Safety Alert',
    headline: 'Stay far away. Keep others away. Do not touch anything.',
    subline:
      'A possible electrical hazard was detected. Normal complaint questions are paused and nothing is being sent.',
    call118: 'Call 118',
    pausedNote: 'Normal intake paused • Nothing is being sent',
    rules: [
      'Stay far away from sparking, fallen, or hanging wires and damaged poles.',
      'Keep children, family members, and passers-by well back from the area.',
      'Never touch wet poles, exposed cables, or electrical equipment.',
      'Call emergency helpline 118 immediately from a safe distance.',
    ],
    dismissDemo: 'Reset hazard (Demo)',
    backHome: 'Return Home',
  },
  review: {
    title: 'Review & Approve',
    subtitle: 'Verify every detail below. Nothing is sent until you tick the box and tap Approve and Send.',
    summaryCardTitle: 'Prepared Complaint Summary',
    confidenceLabel: 'confidence',
    editFields: 'Edit fields',
    channelTitle: 'Choose reporting channel',
    channels: {
      email: 'Email',
      whatsapp: 'WhatsApp',
      both: 'Both',
    },
    recipientLabel: 'Destination',
    previewTabs: {
      email: 'Email preview',
      whatsapp: 'WhatsApp text',
    },
    subjectLabel: 'Subject',
    confirmCheckbox: 'Summary is correct',
    approveBtn: 'Approve and Send',
    saveDraftBtn: 'Save draft only',
    approvalModalTitle: 'Confirm before sending',
    approvalModalEmailDesc: 'You are about to send this from your Gmail to',
    approvalModalWhatsAppDesc: 'You are about to open WhatsApp with this report addressed to',
    approvalModalBothDesc: 'You are about to send this from your Gmail AND open WhatsApp for',
    cancel: 'Cancel',
    confirmSend: 'Send',
    emptyTitle: 'No active complaint draft',
    emptyDesc: 'Start a voice or text session first so Awaz-e-Shehr can prepare your complaint summary.',
    hazardBlocked: 'Electrical hazard flagged. Sending is paused—stay clear and call 118.',
    whatsappTruncated: 'Message trimmed to 1,800 characters for safe WhatsApp link sharing.',
    validationArea: 'Please enter your area or locality before continuing.',
    validationEmail: 'Email subject and message body cannot be empty.',
    validationWhatsapp: 'WhatsApp message text cannot be empty.',
  },
  result: {
    title: 'Action Complete',
    subtitle: 'Here is the verified record of what actually happened.',
    statusTitle: 'Verified Status Timeline',
    copyReport: 'Copy report',
    copied: 'Report copied',
    openWhatsappAgain: 'Open WhatsApp',
    userSaysSentBtn: 'I sent it in WhatsApp',
    refLabel: 'Reference number (user-provided)',
    refHelper: 'Optional: If you received a reference number separately, paste it here for your own record.',
    refPlaceholder: 'Enter reference number...',
    saveRefBtn: 'Save reference',
    newComplaintBtn: 'New complaint',
    viewComplaintsBtn: 'My Complaints',
    emptyTitle: 'No recent complaint result',
    emptyDesc: 'View your saved complaints or start a new complaint.',
    popupBlockedBanner: 'Your browser blocked auto-opening WhatsApp. Tap "Open WhatsApp" below to send.',
  },
  complaints: {
    title: 'My Complaints',
    subtitle: 'Your saved complaint drafts and verified send actions.',
    searchPlaceholder: 'Search area or category...',
    filters: {
      all: 'All',
      outage: 'Outage',
      voltage: 'Voltage',
      transformer: 'Transformer',
      meter: 'Meter',
      billing: 'Billing',
    },
    emptyTitle: 'No saved complaints yet',
    emptyDesc: 'Start a voice or text conversation to prepare your first electricity complaint.',
    startNew: 'Start voice complaint',
    detailsDrawerTitle: 'Complaint Record',
    deleteBtn: 'Delete record',
    deleteConfirmTitle: 'Delete this complaint record?',
    deleteConfirmDesc: 'This permanently removes the record from your saved history.',
    cancel: 'Cancel',
    confirmDelete: 'Delete',
    consumerMaskedLabel: 'Consumer No.',
  },
  help: {
    title: 'Help & Privacy',
    subtitle: 'Transparent explanation of how Awaz-e-Shehr works and protects your privacy.',
    howItWorksTitle: 'How Awaz-e-Shehr works',
    howItWorksItems: [
      'Speak in Urdu, Roman Urdu, or English—or switch to typing anytime.',
      'The AI classifies the electricity issue and asks only for missing details, one question at a time.',
      'Contacts come strictly from a fixed directory; the AI never invents phone numbers or emails.',
      'You review the exact message and must tap Approve before anything is sent.',
    ],
    limitsTitle: 'Important limits of the AI',
    limitsItems: [
      'Awaz-e-Shehr is an independent assistant and is NOT affiliated with or endorsed by K-Electric.',
      'It cannot submit directly into K-Electric internal systems or track restoration times.',
      'Status labels only reflect what this app proved (e.g., Email sent from your Gmail, WhatsApp opened).',
      'In this demo build, all messages route to demo test contacts.',
    ],
    dataUseTitle: 'Privacy & data handling',
    dataUseItems: [
      'Microphone permission is requested only after you tap Start.',
      'Raw voice audio is never recorded or stored.',
      'Your Gmail inbox is never read; only compose/send permission is used upon approval.',
      'Never share CNIC, bank card details, passwords, or OTP codes.',
    ],
    deleteDataBtn: 'Delete all my data',
    deleteDataDesc: 'Clears all saved complaints, drafts, and local session records immediately.',
  },
  settings: {
    title: 'Settings',
    languageTitle: 'Language & Layout',
    englishLabel: 'English / Roman Urdu (LTR)',
    urduLabel: 'اردو — Urdu (RTL)',
    accessibilityTitle: 'Motion & Accessibility',
    reduceMotionLabel: 'Reduce motion',
    reduceMotionDesc: 'Slows orb flow and simplifies transitions across all screens.',
    demoModeTitle: 'Demo Mode',
    demoModeDesc:
      'In demo mode, complaints go to configured demo test contacts rather than K-Electric.',
    googleTitle: 'Google & Gmail Connection',
    googleConnected: 'Connected',
    googleDisconnected: 'Not connected',
    gmailScopeLabel: 'Gmail compose permission (only used after you approve)',
    disconnectBtn: 'Disconnect Gmail',
    connectBtn: 'Connect Google',
    revokeNote: 'Disconnecting clears your session token here. To permanently revoke app access, visit your Google Account permissions:',
    revokeLinkLabel: 'Manage Google Account permissions',
    dataTitle: 'Data & Account',
    deleteAllBtn: 'Delete all data',
    signOutBtn: 'Sign out',
  },
  system: {
    offlineBanner: 'Connection lost — showing cached details. Reconnect when ready.',
    sessionEndedTitle: 'Voice session ended',
    sessionEndedDesc: 'Your 5-minute voice session limit was reached or the connection closed. Collected details are preserved.',
    reconnectBtn: 'Reconnect session',
    unavailableTitle: 'Voice service temporarily unavailable',
    unavailableDesc: 'Live voice quota or connection is unavailable right now. Your collected fields are safe—continue in text mode.',
    useTextFallback: 'Continue in text mode',
    pwaTitle: 'Install Awaz-e-Shehr',
    pwaDesc: 'Add to your home screen for one-tap voice access during power outages.',
    pwaInstallBtn: 'Install app',
    pwaUpdateTitle: 'Update available',
    pwaUpdateDesc: 'Refresh to load the latest version.',
    pwaUpdateBtn: 'Refresh',
    pwaIosHint: 'In Safari, tap Share and then "Add to Home Screen".',
    pwaManualHint: 'Use your browser menu and select "Install app" or "Add to Home Screen".',
    dismiss: 'Dismiss',
  },
};
