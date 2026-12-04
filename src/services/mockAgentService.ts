import {
  isAffirmative,
  isNegative,
  parseChannelPreferenceFromText,
} from '@/lib/confirmation';
import { checkHazardInText, detectUrduScript } from '@/lib/hazard';
import type {
  ComplaintCategory,
  ComplaintFields,
  ComposedReport,
  ImpactLevel,
  Language,
} from '@/types/awaz';
import type { AgentTurnResponse, IAgentService, ScenarioStep } from './interfaces';

const CATEGORY_LABELS_EN: Record<ComplaintCategory, string> = {
  power_outage: 'Power outage',
  voltage_problem: 'Voltage problem',
  transformer_feeder: 'Transformer / Feeder problem',
  broken_wire: 'Broken or hanging wire',
  meter_complaint: 'Meter complaint',
  billing_complaint: 'Billing complaint',
  connection_inquiry: 'Connection inquiry',
};

const IMPACT_LABELS_EN: Record<ImpactLevel, string> = {
  single_home: 'One home only',
  multiple_homes: 'Multiple homes',
  whole_street: 'Whole street / block',
  unknown: 'Not provided',
};

function classifyFromText(text: string): { category: ComplaintCategory; confidence: number } | null {
  const lower = text.toLowerCase();
  if (/(transformer|feeder|pmt|بجلی کا کھمبا|ٹرانسفارمر|فیڈر)/i.test(lower)) {
    return { category: 'transformer_feeder', confidence: 0.92 };
  }
  if (/(voltage|fluctuat|dim|کم وولٹیج|وولٹیج)/i.test(lower)) {
    return { category: 'voltage_problem', confidence: 0.91 };
  }
  if (/(meter|میٹر)/i.test(lower)) {
    return { category: 'meter_complaint', confidence: 0.89 };
  }
  if (/(bill|overbill|بل|زیادہ بل)/i.test(lower)) {
    return { category: 'billing_complaint', confidence: 0.9 };
  }
  if (/(new connection|connection|کنکشن)/i.test(lower)) {
    return { category: 'connection_inquiry', confidence: 0.86 };
  }
  if (/(light nahi|no light|no power|outage|blackout|bijli nahi|load shedding|بجلی نہیں|لائٹ نہیں)/i.test(lower)) {
    return { category: 'power_outage', confidence: 0.95 };
  }
  return null;
}

function extractArea(text: string): string | null {
  const areas = [
    'Gulshan-e-Iqbal',
    'Gulistan-e-Johar',
    'North Nazimabad',
    'Nazimabad',
    'Clifton',
    'DHA',
    'Defence',
    'PECHS',
    'Bahadurabad',
    'Korangi',
    'Malir',
    'Saddar',
    'Lyari',
    'FB Area',
    'Federal B Area',
    'Tariq Road',
    'Shah Faisal',
    'Liaquatabad',
    'Orangi',
    'Surjani',
  ];
  for (const area of areas) {
    if (text.toLowerCase().includes(area.toLowerCase())) {
      const blockMatch = text.match(/block\s*[-#]?\s*[0-9a-zA-Z-]+/i);
      const phaseMatch = text.match(/phase\s*[-#]?\s*[0-9a-zA-Z-]+/i);
      const sectorMatch = text.match(/sector\s*[-#]?\s*[0-9a-zA-Z-]+/i);
      const suffix = blockMatch?.[0] || phaseMatch?.[0] || sectorMatch?.[0];
      return suffix ? `${area}, ${suffix}` : area;
    }
  }
  if (text.includes('گلشن')) return 'گلشنِ اقبال';
  if (text.includes('کلفٹن')) return 'کلفٹن';
  if (text.includes('ناظم آباد')) return 'ناظم آباد';
  return null;
}

function extractStartedAt(text: string): string | null {
  const lower = text.toLowerCase();
  if (/kal raat|last night|کل رات/i.test(lower)) return 'Last night';
  if (/subah|morning|صبح/i.test(lower)) return 'This morning';
  if (/abhi|just now|ابھی/i.test(lower)) return 'Just now';
  const hoursMatch = lower.match(/(\d+)\s*(hour|hours|ghante|گھنٹے)/);
  if (hoursMatch) return `${hoursMatch[1]} hours ago`;
  const timeMatch = lower.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm|baje))\b/i);
  if (timeMatch) return `Since ${timeMatch[1]}`;
  return null;
}

function extractImpact(text: string): ImpactLevel | null {
  const lower = text.toLowerCase();
  if (/(whole street|puri gali|poori gali|entire street|all houses|mohalla|پوری گلی|سب گھروں)/i.test(lower)) {
    return 'whole_street';
  }
  if (/(multiple|neighbors|neighbours|sab|many|کئی گھر|پڑوسی)/i.test(lower)) {
    return 'multiple_homes';
  }
  if (/(only my|sirf mere|single|just my|sirf hamare ghar|صرف میرا)/i.test(lower)) {
    return 'single_home';
  }
  return null;
}

function extractConsumerNumber(text: string): string | null {
  const match = text.match(/\b(?:LA|KE|AL)?[- ]?\d{6,13}\b/i);
  return match ? match[0].trim() : null;
}

export const mockAgentService: IAgentService = {
  async processUserInput({
    input,
    currentFields,
    language,
    pendingConfirmation,
  }): Promise<AgentTurnResponse> {
    await new Promise((resolve) => setTimeout(resolve, 450));

    // Deterministic code-level hazard check runs first.
    const hazardCheck = checkHazardInText(input);
    if (hazardCheck.hazard) {
      return {
        replyText:
          language === 'ur'
            ? 'خطرے کی نشاندہی ہوئی ہے۔ براہ کرم دور رہیں، کسی چیز کو نہ چھوئیں، اور 118 پر کال کریں۔'
            : 'Safety hazard detected. Please stay far away, do not touch anything, and call 118 immediately.',
        replyIsUrdu: language === 'ur',
        updatedFields: {
          hazardDetected: true,
          hazardNote: hazardCheck.matchedTerm,
        },
        hazardTriggered: true,
        hazardReason: hazardCheck.matchedTerm ?? 'electrical hazard',
      };
    }

    const updatedFields: Partial<ComplaintFields> = {};
    const trimmed = input.trim();
    const isUrdu = language === 'ur' || detectUrduScript(trimmed);

    // Handle active confirmation state first
    if (pendingConfirmation) {
      const requestedChannels = parseChannelPreferenceFromText(trimmed);
      if (isNegative(trimmed)) {
        return {
          replyText: isUrdu
            ? 'ٹھیک ہے، ابھی نہیں بھیجا جا رہا۔ بتائیں کیا تبدیل کرنا ہے یا منسوخ کریں۔'
            : 'Okay, I will not send it yet. Tell me what you would like to change.',
          replyIsUrdu: isUrdu,
          updatedFields,
          hazardTriggered: false,
        };
      }
      if (requestedChannels && !isAffirmative(trimmed)) {
        const channelLabel =
          requestedChannels.length === 2
            ? isUrdu
              ? 'ای میل اور واٹس ایپ'
              : 'Email and WhatsApp'
            : requestedChannels[0] === 'ke_whatsapp'
            ? isUrdu
              ? 'واٹس ایپ'
              : 'WhatsApp'
            : isUrdu
            ? 'ای میل'
            : 'Email';
        return {
          replyText: isUrdu
            ? `ٹھیک ہے، ${channelLabel} منتخب کر دیا ہے۔ کیا میں یہ شکایت آپ کی طرف سے بھیج دوں؟`
            : `Updated to ${channelLabel}. Shall I send this complaint on your behalf?`,
          replyIsUrdu: isUrdu,
          updatedFields,
          hazardTriggered: false,
          confirmationRequest: { channelIds: requestedChannels },
        };
      }
      if (isAffirmative(trimmed)) {
        const channels = requestedChannels ?? pendingConfirmation.channelIds;
        return {
          replyText: isUrdu
            ? 'جی ہاں، ابھی آپ کی شکایت بھیجی جا رہی ہے۔'
            : 'Confirmed — submitting your complaint now.',
          replyIsUrdu: isUrdu,
          updatedFields,
          hazardTriggered: false,
          submitRequest: { channelIds: channels },
        };
      }
    }

    if (!currentFields.category) {
      const classified = classifyFromText(trimmed);
      if (classified) {
        updatedFields.category = classified.category;
        updatedFields.categoryConfidence = classified.confidence;
      }
    }

    if (!currentFields.area) {
      const area = extractArea(trimmed);
      if (area) updatedFields.area = area;
      else if (
        currentFields.category &&
        !currentFields.area &&
        trimmed.length >= 3 &&
        !/^(skip|no|nahi|نہیں)/i.test(trimmed)
      ) {
        updatedFields.area = trimmed;
      }
    }

    if (!currentFields.startedAt) {
      const started = extractStartedAt(trimmed);
      if (started) updatedFields.startedAt = started;
      else if (currentFields.category && currentFields.area && !currentFields.startedAt) {
        updatedFields.startedAt = trimmed;
      }
    }

    if (!currentFields.impact) {
      const impact = extractImpact(trimmed);
      if (impact) updatedFields.impact = impact;
    }

    if (!currentFields.consumerNumber) {
      const consumer = extractConsumerNumber(trimmed);
      if (consumer) updatedFields.consumerNumber = consumer;
    }

    const merged: ComplaintFields = { ...currentFields, ...updatedFields };

    // Ask ONE missing question at a time
    if (!merged.category) {
      return {
        replyText: isUrdu
          ? 'براہ کرم بتائیں کہ بجلی کا کیا مسئلہ ہے؟ مثلاً بجلی کی بندش، وولٹیج یا میٹر کی خرابی۔'
          : 'Could you briefly tell me what electricity issue you are facing—for example outage, low voltage, or meter fault?',
        replyIsUrdu: isUrdu,
        updatedFields,
        hazardTriggered: false,
      };
    }

    if (!merged.area) {
      return {
        replyText: isUrdu
          ? 'سمجھ گیا۔ آپ کراچی کے کس علاقے اور بلاک میں رہتے ہیں؟'
          : 'Got it. Which area or block in Karachi are you reporting from?',
        replyIsUrdu: isUrdu,
        updatedFields,
        hazardTriggered: false,
      };
    }

    if (!merged.startedAt) {
      return {
        replyText: isUrdu ? 'یہ مسئلہ کب سے شروع ہوا ہے؟' : 'When did this problem start?',
        replyIsUrdu: isUrdu,
        updatedFields,
        hazardTriggered: false,
      };
    }

    if (!merged.impact) {
      return {
        replyText: isUrdu
          ? 'کیا صرف آپ کا گھر متاثر ہے یا پوری گلی اور دیگر گھر بھی متاثر ہیں؟'
          : 'Is only your home affected, or is the whole street / multiple homes affected?',
        replyIsUrdu: isUrdu,
        updatedFields,
        hazardTriggered: false,
      };
    }

    const skipConsumer = /(skip|no|nahi|don't know|nahin|نہیں|معلوم نہیں|چھوڑیں)/i.test(trimmed);
    const summary = `${CATEGORY_LABELS_EN[merged.category]} in ${merged.area} (${merged.startedAt}), affecting ${IMPACT_LABELS_EN[merged.impact].toLowerCase()}.`;

    if (!merged.consumerNumber && !currentFields.summary && !skipConsumer) {
      return {
        replyText: isUrdu
          ? 'اگر آپ کے پاس کنزیومر نمبر موجود ہے تو بتا دیں، ورنہ آپ اسے چھوڑ سکتے ہیں۔'
          : 'If you have your consumer number handy, please share it—or say skip.',
        replyIsUrdu: isUrdu,
        updatedFields: { ...updatedFields, summary },
        hazardTriggered: false,
      };
    }

    const preferredChannels = parseChannelPreferenceFromText(trimmed) ?? ['ke_email'];
    const channelLabel =
      preferredChannels.length === 2
        ? isUrdu
          ? 'ای میل اور واٹس ایپ'
          : 'Email and WhatsApp'
        : preferredChannels[0] === 'ke_whatsapp'
        ? isUrdu
          ? 'واٹس ایپ'
          : 'WhatsApp'
        : isUrdu
        ? 'ای میل (جی میل)'
        : 'Email (Gmail)';

    return {
      replyText: isUrdu
        ? `خلاصہ: ${merged.area} میں ${merged.startedAt} سے ${CATEGORY_LABELS_EN[merged.category]} کا مسئلہ ہے۔ ہم ${channelLabel} کے ذریعے بھیجیں گے۔ کیا میں یہ شکایت آپ کی طرف سے بھیج دوں؟`
        : `Summary: ${summary} I will send it via ${channelLabel}. Shall I send this complaint on your behalf?`,
      replyIsUrdu: isUrdu,
      updatedFields: { ...updatedFields, summary },
      hazardTriggered: false,
      confirmationRequest: { channelIds: preferredChannels },
    };
  },

  composeReport(
    fields: ComplaintFields,
    _language?: Language,
    userDisplayName?: string
  ): ComposedReport {
    void _language;
    const categoryLabel = fields.category
      ? CATEGORY_LABELS_EN[fields.category]
      : 'Electricity issue (Not provided)';
    const area = fields.area || 'Not provided';
    const started = fields.startedAt || 'Not provided';
    const impact = fields.impact ? IMPACT_LABELS_EN[fields.impact] : 'Not provided';
    const consumer = fields.consumerNumber || 'Not provided';
    const summary =
      fields.summary ||
      `${categoryLabel} reported in ${area} starting ${started}.`;
    const signOffName = userDisplayName?.trim() || 'Resident';

    const emailSubject = `Electricity Complaint: ${categoryLabel} — ${area}`;
    const emailBody = [
      'Dear Team,',
      '',
      'Please find the electricity complaint details below:',
      '',
      `- Category: ${categoryLabel}`,
      `- Area / Location: ${area}`,
      `- Started: ${started}`,
      `- Impact: ${impact}`,
      `- Consumer Number: ${consumer}`,
      `- Hazard Reported: ${fields.hazardDetected ? 'Yes (Safety alert triggered)' : 'No'}`,
      '',
      `Summary: ${summary}`,
      '',
      'Regards,',
      signOffName,
      '',
      'Prepared via Awaz-e-Shehr (independent assistant).',
    ].join('\n');

    const whatsappText = [
      `*Electricity Complaint (${categoryLabel})*`,
      `Area: ${area}`,
      `Started: ${started}`,
      `Impact: ${impact}`,
      `Consumer No: ${consumer}`,
      `Summary: ${summary}`,
      '',
      `Regards, ${signOffName}`,
    ].join('\n');

    return {
      emailSubject,
      emailBody,
      whatsappText,
    };
  },

  getScenarioA(): ScenarioStep[] {
    return [
      {
        delayMs: 300,
        orbState: 'connecting',
      },
      {
        delayMs: 900,
        orbState: 'listening',
        speaker: 'user',
        text: 'Hamare area mein kal raat se...',
        interim: true,
      },
      {
        delayMs: 1200,
        orbState: 'thinking',
        speaker: 'user',
        text: 'Hamare area mein kal raat se light nahi hai.',
        interim: false,
        fieldUpdates: {
          category: 'power_outage',
          categoryConfidence: 0.96,
          startedAt: 'Last night',
        },
      },
      {
        delayMs: 1100,
        orbState: 'speaking',
        speaker: 'agent',
        text: 'Samajh gaya, kal raat se bijli band hai. Aap kis area mein rehte hain?',
      },
      {
        delayMs: 1800,
        orbState: 'listening',
        speaker: 'user',
        text: 'Gulshan-e-Iqbal Block 13-D mein.',
        interim: false,
      },
      {
        delayMs: 900,
        orbState: 'thinking',
        fieldUpdates: {
          area: 'Gulshan-e-Iqbal, Block 13-D',
        },
      },
      {
        delayMs: 1000,
        orbState: 'speaking',
        speaker: 'agent',
        text: 'Shukriya. Kya sirf aapka ghar mutasir hai ya poori gali mein light nahi hai?',
      },
      {
        delayMs: 1700,
        orbState: 'listening',
        speaker: 'user',
        text: 'Poori gali mein kal raat 11:30 baje se light nahi hai.',
        interim: false,
      },
      {
        delayMs: 900,
        orbState: 'thinking',
        fieldUpdates: {
          startedAt: 'Last night, 11:30 PM',
          impact: 'whole_street',
        },
      },
      {
        delayMs: 1000,
        orbState: 'speaking',
        speaker: 'agent',
        text: 'Theek hai. Kya aap apna consumer number share karna chahenge? Yeh optional hai.',
      },
      {
        delayMs: 1600,
        orbState: 'listening',
        speaker: 'user',
        text: 'Ji, consumer number LA-8834912 hai.',
        interim: false,
      },
      {
        delayMs: 900,
        orbState: 'thinking',
        fieldUpdates: {
          consumerNumber: 'LA-8834912',
          summary:
            'Complete power outage in Gulshan-e-Iqbal, Block 13-D affecting the whole street since last night at 11:30 PM. No electrical hazard observed.',
        },
      },
      {
        delayMs: 1100,
        orbState: 'speaking',
        speaker: 'agent',
        text: 'Summary: Gulshan-e-Iqbal Block 13-D mein kal raat 11:30 se poori gali ki bijli band hai. Main Email ke zariye bhejne ke liye tayyar hoon. Kya main yeh complaint aap ki taraf se bhej doon?',
        requestConfirmation: { channelIds: ['ke_email'] },
      },
      {
        delayMs: 1200,
        orbState: 'idle',
      },
    ];
  },

  getScenarioB(): ScenarioStep[] {
    return [
      {
        delayMs: 250,
        orbState: 'connecting',
      },
      {
        delayMs: 700,
        orbState: 'listening',
        speaker: 'user',
        text: 'Gali ke pole par sparking ho rahi hai aur hanging wire giri hui hai!',
        interim: false,
      },
      {
        delayMs: 450,
        orbState: 'hazard',
        fieldUpdates: {
          category: 'broken_wire',
          categoryConfidence: 0.99,
          hazardDetected: true,
          hazardNote: 'sparking / hanging wire',
        },
        triggerHazard: true,
      },
    ];
  },
};
