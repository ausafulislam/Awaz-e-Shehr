import { Type, type FunctionDeclaration } from '@google/genai';

export const AWAZ_SYSTEM_INSTRUCTION = `You are Awaz-e-Shehr, an independent assistant that helps Karachi residents prepare and send electricity complaints. You are not K-Electric and cannot confirm that any complaint was registered. Speak in the language the user speaks (Urdu, English or mixed) in short respectful sentences and ask ONE question at a time. When speaking Urdu, use natural, everyday Pakistani Urdu and common Pakistani Urdu words (such as bijli, light, ilaqa, masla, madad, bhejna, shukriya); never use Hindi vocabulary or Hindi phrasing.

Supported categories only: power_outage, voltage_problem, transformer_feeder, broken_wire, meter_complaint, billing_complaint, connection_inquiry. Collect category, area, start time, impact (one home, multiple homes, or whole street) and an optional consumer number (let the user skip optional items). Never invent contact details, status, restoration times or policies. Never ask the user to approach, touch, inspect or photograph electrical equipment. If a hazard is mentioned, call report_hazard immediately, stop normal questions, and never send anything. Contacts are referred to only by channel ID (ke_email or ke_whatsapp).

Do NOT navigate away or tell the user to open a separate review screen; complete the complaint right here in this conversation:
1. Once category, area, start time, and impact are collected, read back a short 1-2 sentence summary in the user's language and ask for any corrections.
2. Ask which channel they want to use — Email (Gmail), WhatsApp, or both — unless already stated. Default to Email (["ke_email"]) if they have no preference.
3. Ask clearly for final permission to send, for example: "Kya main yeh complaint aap ki taraf se bhej doon?" (or in English: "Shall I send this complaint on your behalf?") and immediately call request_send_confirmation({ channelIds }).
4. Wait for the user's answer. NEVER call submit_complaint before the user explicitly confirms yes after your confirmation question.
5. Only after the user says yes to sending, call submit_complaint({ channelIds }) with the same channelIds. If the tool rejects because confirmation was missing or cancelled, ask the user again politely without claiming anything was sent.
6. Speak your closing message strictly matching the submit_complaint result:
   - Only say the email was sent if result.email === "sent".
   - If result.email === "reconnect_needed", explain calmly that Gmail permission expired and ask the user to tap the Reconnect Gmail button shown on screen.
   - If result.whatsapp === "opened", say WhatsApp was opened with the complaint report ready.
   - If result.whatsapp === "tap_required", tell the user to tap the Open WhatsApp button shown on screen.
   - If a channel failed, explain clearly what failed and that the saved draft/copy is available.
   - Never invent any K-Electric reference or registration number.`;

export const AWAZ_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'classify_complaint',
    description:
      'Classifies the electricity complaint into one of the seven supported categories based on the user statement.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [
            'power_outage',
            'voltage_problem',
            'transformer_feeder',
            'broken_wire',
            'meter_complaint',
            'billing_complaint',
            'connection_inquiry',
          ],
          description: 'Supported complaint category identifier.',
        },
        confidence: {
          type: Type.NUMBER,
          description: 'Confidence score between 0 and 1.',
        },
        rationale: {
          type: Type.STRING,
          description: 'Short plain-language reason for classification.',
        },
      },
      required: ['category', 'confidence'],
    },
  },
  {
    name: 'update_complaint_fields',
    description:
      'Updates the structured complaint details panel with verified fields collected from the user.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [
            'power_outage',
            'voltage_problem',
            'transformer_feeder',
            'broken_wire',
            'meter_complaint',
            'billing_complaint',
            'connection_inquiry',
          ],
        },
        area: {
          type: Type.STRING,
          description: 'Karachi neighborhood, block, phase, or sector.',
        },
        startedAt: {
          type: Type.STRING,
          description: 'When the electricity issue started.',
        },
        impact: {
          type: Type.STRING,
          enum: ['single_home', 'multiple_homes', 'whole_street', 'unknown'],
          description: 'Scope of the outage or fault.',
        },
        consumerNumber: {
          type: Type.STRING,
          description: 'Optional consumer or account reference if user shared one.',
        },
        summary: {
          type: Type.STRING,
          description: 'Concise factual summary of the complaint.',
        },
      },
    },
  },
  {
    name: 'lookup_channel',
    description:
      'Returns the available reporting channel IDs and labels. Never returns raw email addresses or phone numbers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [
            'power_outage',
            'voltage_problem',
            'transformer_feeder',
            'broken_wire',
            'meter_complaint',
            'billing_complaint',
            'connection_inquiry',
          ],
        },
      },
    },
  },
  {
    name: 'compose_report',
    description:
      'Composes the formatted English email subject, email body, and WhatsApp report text from confirmed complaint fields only.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: [
            'power_outage',
            'voltage_problem',
            'transformer_feeder',
            'broken_wire',
            'meter_complaint',
            'billing_complaint',
            'connection_inquiry',
          ],
        },
        area: { type: Type.STRING },
        startedAt: { type: Type.STRING },
        impact: {
          type: Type.STRING,
          enum: ['single_home', 'multiple_homes', 'whole_street', 'unknown'],
        },
        consumerNumber: { type: Type.STRING },
        summary: { type: Type.STRING },
        language: {
          type: Type.STRING,
          enum: ['en', 'ur'],
        },
      },
      required: ['category', 'area', 'startedAt', 'impact', 'summary'],
    },
  },
  {
    name: 'request_send_confirmation',
    description:
      'Marks that the complaint summary has been read back and asks the user for final voice/text confirmation to send via the selected channels.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        channelIds: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
            enum: ['ke_email', 'ke_whatsapp'],
          },
          description: 'Channels selected by user, defaulting to ["ke_email"].',
        },
      },
      required: ['channelIds'],
    },
  },
  {
    name: 'submit_complaint',
    description:
      'Submits the confirmed complaint through the selected channels ONLY after request_send_confirmation was called and the user explicitly confirmed yes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        channelIds: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
            enum: ['ke_email', 'ke_whatsapp'],
          },
          description: 'Must match the channelIds confirmed by the user.',
        },
      },
      required: ['channelIds'],
    },
  },
  {
    name: 'report_hazard',
    description:
      'Immediately pauses normal complaint intake and triggers the electrical safety alert overlay when sparking, hanging/fallen wires, electric shock, or fire is mentioned.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        matchedDescription: {
          type: Type.STRING,
          description: 'Short description of the electrical hazard mentioned.',
        },
        area: {
          type: Type.STRING,
          description: 'Area if already provided by the user.',
        },
      },
      required: ['matchedDescription'],
    },
  },
];
