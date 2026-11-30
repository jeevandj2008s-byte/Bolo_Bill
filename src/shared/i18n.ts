import type { LangCode } from './types';

export interface PhraseSet {
  langLabel: string;
  speakPrompt: string;
  listening: string;
  thinking: string;
  offlineBadge: string;
  onlineBadge: string;
  homeTab: string;
  ledgerTab: string;
  testTab: string;
  recentEntries: string;
  totalOutstanding: string;
  overdueCount: string;
  todayUdhaar: string;
  daysLate: (days: number) => string;
  onTime: string;
  noEntries: string;
  voiceSearchHint: string;
  clearFilter: string;
  tapToSpeak: string;
  lowConfidence: string;
  tryAgain: string;
  cancelled: string;
  discarded: string;
  savedChimeMsg: string;
  askAmount: string;
  askCustomer: string;
  askConfirmAgain: string;
  highValueConfirm: (words: string) => string;
  amountOutOfRange: string;
  networkWeak: string;
  noOverdue: string;
  noPhoneSkipped: (name: string) => string;
  remindAsk: string;
  remindSent: string;
  remindSkipped: string;
  ambiguousNames: (a: string, b: string) => string;
  newCustomerAsk: (name: string) => string;
  yesLabel: string;
  noLabel: string;
  sendLabel: string;
  skipLabel: string;
  readbackUdhaar: (name: string, amount: string, dateText: string) => string;
  readbackPayment: (name: string, amount: string, remaining: string) => string;
  readbackFix: (name: string, amount: string, dateText: string) => string;
  summaryTotal: (total: string, today: string, topThree: string) => string;
  summaryCustomer: (name: string, balance: string, dueText: string) => string;
  remindTemplate: (name: string, balance: string, daysLate: number) => string;
}

export const PHRASES: Record<LangCode, PhraseSet> = {
  hi: {
    langLabel: 'हिन्दी',
    speakPrompt: 'बोलने के लिए माइक दबाएं',
    listening: 'सुन रहा हूँ...',
    thinking: 'समझ रहा हूँ...',
    offlineBadge: 'ऑफ़लाइन',
    onlineBadge: 'ऑनलाइन',
    homeTab: 'होम',
    ledgerTab: 'खाता',
    testTab: 'टेस्ट',
    recentEntries: 'आखिरी 5 एंट्री',
    totalOutstanding: 'कुल बाकी',
    overdueCount: 'ओवरड्यू',
    todayUdhaar: 'आज का उधार',
    daysLate: (d) => `${d} दिन लेट`,
    onTime: 'समय पर',
    noEntries: 'अभी कोई एंट्री नहीं है',
    voiceSearchHint: 'बोलकर ग्राहक खोजें',
    clearFilter: 'सब दिखाएं',
    tapToSpeak: 'बोलें',
    lowConfidence: 'थोड़ा और पास से बोलो।',
    tryAgain: 'दोबारा बोलो।',
    cancelled: 'ठीक है, रद्द किया।',
    discarded: 'ठीक है, फिर से बोलो।',
    savedChimeMsg: 'सेव हो गया।',
    askAmount: 'कितने का?',
    askCustomer: 'किसका?',
    askConfirmAgain: 'समझ नहीं आया। सही है? हाँ या नहीं बोलो।',
    highValueConfirm: (words) => `${words}। पक्का?`,
    amountOutOfRange: 'इतना बड़ा अमाउंट? दोबारा बोलो।',
    networkWeak: 'नेटवर्क कम है, फिर से ट्राई करो।',
    noOverdue: 'कोई ओवरड्यू ग्राहक नहीं है।',
    noPhoneSkipped: (name) => `${name} का नंबर नहीं है, आगे बढ़ रहा हूँ।`,
    remindAsk: 'भेज दूँ?',
    remindSent: 'व्हाट्सएप खोल रहा हूँ।',
    remindSkipped: 'ठीक है, अगला देखते हैं।',
    ambiguousNames: (a, b) => `${a} या ${b}?`,
    newCustomerAsk: (name) => `नया ग्राहक है? ${name} जोड़ूँ?`,
    yesLabel: 'हाँ, सही है',
    noLabel: 'नहीं, गलत',
    sendLabel: 'भेज दो',
    skipLabel: 'रहने दो',
    readbackUdhaar: (name, amt, dateText) => `${name}, ${amt}${dateText ? `, ${dateText}` : ''}। सही है?`,
    readbackPayment: (name, amt, rem) => `${name}, ${amt} मिले। बाकी ${rem}। सही है?`,
    readbackFix: (name, amt, dateText) => `बदलाव: ${name}, ${amt}${dateText ? `, ${dateText}` : ''}। सही है?`,
    summaryTotal: (total, today, top) => `कुल बाकी ${total} है। आज का नया उधार ${today}। ${top}`,
    summaryCustomer: (name, bal, due) => `${name} का बाकी ${bal} है।${due ? ` ${due}` : ''}`,
    remindTemplate: (name, bal, days) =>
      `नमस्ते ${name} जी, आपका ${bal} का उधार ${days} दिन से बाकी है। कृपया जल्द जमा करें। धन्यवाद।`,
  },
  kn: {
    langLabel: 'ಕನ್ನಡ',
    speakPrompt: 'ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ',
    listening: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ...',
    thinking: 'ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ...',
    offlineBadge: 'ಆಫ್‌ಲೈನ್',
    onlineBadge: 'ಆನ್‌ಲೈನ್',
    homeTab: 'ಹೋಮ್',
    ledgerTab: 'ಖಾತೆ',
    testTab: 'ಟೆಸ್ಟ್',
    recentEntries: 'ಕೊನೆಯ 5 ಎಂಟ್ರಿಗಳು',
    totalOutstanding: 'ಒಟ್ಟು ಬಾಕಿ',
    overdueCount: 'ಬಾಕಿ ಮೀರಿದೆ',
    todayUdhaar: 'ಇಂದಿನ ಉದ್ರಿ',
    daysLate: (d) => `${d} ದಿನ ತಡ`,
    onTime: 'ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ',
    noEntries: 'ಇನ್ನೂ ಯಾವುದೇ ಎಂಟ್ರಿ ಇಲ್ಲ',
    voiceSearchHint: 'ಹೆಸರು ಹೇಳಿ ಹುಡುಕಿ',
    clearFilter: 'ಎಲ್ಲಾ ತೋರಿಸು',
    tapToSpeak: 'ಮಾತನಾಡಿ',
    lowConfidence: 'ಸ್ವಲ್ಪ ಹತ್ತಿರದಿಂದ ಹೇಳಿ.',
    tryAgain: 'ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ.',
    cancelled: 'ಸರಿ, ರದ್ದು ಮಾಡಲಾಗಿದೆ.',
    discarded: 'ಸರಿ, ಮತ್ತೆ ಹೇಳಿ.',
    savedChimeMsg: 'ಸೇವ್ ಆಗಿದೆ.',
    askAmount: 'ಎಷ್ಟು ರೂಪಾಯಿ?',
    askCustomer: 'ಯಾರ ಹೆಸರು?',
    askConfirmAgain: 'ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.',
    highValueConfirm: (words) => `${words}. ಖಚಿತನಾ?`,
    amountOutOfRange: 'ಇಷ್ಟು ದೊಡ್ಡ ಮೊತ್ತವಾ? ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ.',
    networkWeak: 'ನೆಟ್‌ವರ್ಕ್ ಕಡಿಮೆ ಇದೆ, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    noOverdue: 'ಯಾರೂ ಬಾಕಿ ಮೀರಿದ ಗ್ರಾಹಕರಿಲ್ಲ.',
    noPhoneSkipped: (name) => `${name} ಫೋನ್ ನಂಬರ್ ಇಲ್ಲ, ಮುಂದೆ ಹೋಗುತ್ತಿದ್ದೇನೆ.`,
    remindAsk: 'ಕಳುಹಿಸಲಾ?',
    remindSent: 'ವಾಟ್ಸಾಪ್ ತೆರೆಯುತ್ತಿದ್ದೇನೆ.',
    remindSkipped: 'ಸರಿ, ಮುಂದಿನದು ನೋಡೋಣ.',
    ambiguousNames: (a, b) => `${a} ಅಥವಾ ${b}?`,
    newCustomerAsk: (name) => `ಹೊಸ ಗ್ರಾಹಕರಾ? ${name} ಸೇರಿಸಲಾ?`,
    yesLabel: 'ಹೌದು, ಸರಿ',
    noLabel: 'ಇಲ್ಲ, ತಪ್ಪು',
    sendLabel: 'ಕಳುಹಿಸಿ',
    skipLabel: 'ಬೇಡ, ಬಿಡಿ',
    readbackUdhaar: (name, amt, dateText) => `${name}, ${amt}${dateText ? `, ${dateText}` : ''}. ಸರಿಯಾ?`,
    readbackPayment: (name, amt, rem) => `${name}, ${amt} ಬಂತು. ಬಾಕಿ ${rem}. ಸರಿಯಾ?`,
    readbackFix: (name, amt, dateText) => `ಬದಲಾವಣೆ: ${name}, ${amt}${dateText ? `, ${dateText}` : ''}. ಸರಿಯಾ?`,
    summaryTotal: (total, today, top) => `ಒಟ್ಟು ಬಾಕಿ ${total}. ಇಂದಿನ ಉದ್ರಿ ${today}. ${top}`,
    summaryCustomer: (name, bal, due) => `${name} ಅವರ ಬಾಕಿ ${bal}.${due ? ` ${due}` : ''}`,
    remindTemplate: (name, bal, days) =>
      `ನಮಸ್ಕಾರ ${name} ಅವರೆ, ನಿಮ್ಮ ${bal} ಉದ್ರಿ ${days} ದಿನಗಳಿಂದ ಬಾಕಿ ಇದೆ. ದಯವಿಟ್ಟು ಬೇಗ ಪಾವತಿಸಿ. ಧನ್ಯವಾದಗಳು.`,
  },
  mr: {
    langLabel: 'मराठी',
    speakPrompt: 'बोलण्यासाठी माइक दाबा',
    listening: 'ऐकत आहे...',
    thinking: 'समजत आहे...',
    offlineBadge: 'ऑफलाइन',
    onlineBadge: 'ऑनलाइन',
    homeTab: 'होम',
    ledgerTab: 'खाते',
    testTab: 'टेस्ट',
    recentEntries: 'शेवटच्या 5 नोंदी',
    totalOutstanding: 'एकूण बाकी',
    overdueCount: 'थकित',
    todayUdhaar: 'आजची उधारी',
    daysLate: (d) => `${d} दिवस उशीर`,
    onTime: 'वेळेवर',
    noEntries: 'अजून कोणतीही नोंद नाही',
    voiceSearchHint: 'बोलून ग्राहक शोधा',
    clearFilter: 'सर्व दाखवा',
    tapToSpeak: 'बोला',
    lowConfidence: 'थोडं जवळून बोला.',
    tryAgain: 'पुन्हा बोला.',
    cancelled: 'ठीक आहे, रद्द केले.',
    discarded: 'ठीक आहे, पुन्हा बोला.',
    savedChimeMsg: 'सेव्ह झाले.',
    askAmount: 'किती रुपये?',
    askCustomer: 'कोणाचे नाव?',
    askConfirmAgain: 'नीट कळले नाही. हो किंवा नाही बोला.',
    highValueConfirm: (words) => `${words}. नक्की का?`,
    amountOutOfRange: 'इतकी मोठी रक्कम? पुन्हा बोला.',
    networkWeak: 'नेटवर्क कमी आहे, पुन्हा प्रयत्न करा.',
    noOverdue: 'कोणीही थकित ग्राहक नाही.',
    noPhoneSkipped: (name) => `${name} यांचा नंबर नाही, पुढे जात आहे.`,
    remindAsk: 'पाठवू का?',
    remindSent: 'व्हॉट्सअॅप उघडत आहे.',
    remindSkipped: 'ठीक आहे, पुढचे पाहू.',
    ambiguousNames: (a, b) => `${a} की ${b}?`,
    newCustomerAsk: (name) => `नवीन ग्राहक आहे का? ${name} जोडू का?`,
    yesLabel: 'हो, बरोबर',
    noLabel: 'नाही, चूक',
    sendLabel: 'पाठवा',
    skipLabel: 'राहू द्या',
    readbackUdhaar: (name, amt, dateText) => `${name}, ${amt}${dateText ? `, ${dateText}` : ''}. बरोबर आहे का?`,
    readbackPayment: (name, amt, rem) => `${name}, ${amt} मिळाले. बाकी ${rem}. बरोबर आहे का?`,
    readbackFix: (name, amt, dateText) => `बदल: ${name}, ${amt}${dateText ? `, ${dateText}` : ''}. बरोबर आहे का?`,
    summaryTotal: (total, today, top) => `एकूण बाकी ${total} आहे. आजची उधारी ${today}. ${top}`,
    summaryCustomer: (name, bal, due) => `${name} यांची बाकी ${bal} आहे.${due ? ` ${due}` : ''}`,
    remindTemplate: (name, bal, days) =>
      `नमस्कार ${name}, तुमची ${bal} उधारी ${days} दिवसांपासून बाकी आहे. कृपया लवकर जमा करा. धन्यवाद.`,
  },
  ta: {
    langLabel: 'தமிழ்',
    speakPrompt: 'பேச மைக்கை அழுத்தவும்',
    listening: 'கேட்கிறேன்...',
    thinking: 'புரிந்துகொள்கிறேன்...',
    offlineBadge: 'ஆஃப்லைன்',
    onlineBadge: 'ஆன்லைன்',
    homeTab: 'முகப்பு',
    ledgerTab: 'கணக்கு',
    testTab: 'சோதனை',
    recentEntries: 'கடைசி 5 பதிவுகள்',
    totalOutstanding: 'மொத்த பாக்கி',
    overdueCount: 'தாமதம்',
    todayUdhaar: 'இன்றைய கடன்',
    daysLate: (d) => `${d} நாள் தாமதம்`,
    onTime: 'நேரத்தில்',
    noEntries: 'இன்னும் பதிவுகள் இல்லை',
    voiceSearchHint: 'பெயர் சொல்லி தேடுங்கள்',
    clearFilter: 'அனைத்தையும் காட்டு',
    tapToSpeak: 'பேசுங்கள்',
    lowConfidence: 'கொஞ்சம் அருகில் இருந்து பேசுங்கள்.',
    tryAgain: 'மீண்டும் சொல்லுங்கள்.',
    cancelled: 'சரி, ரத்து செய்யப்பட்டது.',
    discarded: 'சரி, மீண்டும் சொல்லுங்கள்.',
    savedChimeMsg: 'சேமிக்கப்பட்டது.',
    askAmount: 'எவ்வளவு ரூபாய்?',
    askCustomer: 'யாருடைய பெயர்?',
    askConfirmAgain: 'புரியவில்லை. ஆமாம் அல்லது இல்லை என்று சொல்லுங்கள்.',
    highValueConfirm: (words) => `${words}. உறுதியா?`,
    amountOutOfRange: 'இவ்வளவு பெரிய தொகையா? மீண்டும் சொல்லுங்கள்.',
    networkWeak: 'நெட்வொர்க் குறைவாக உள்ளது, மீண்டும் முயற்சிக்கவும்.',
    noOverdue: 'தாமதமான வாடிக்கையாளர்கள் யாரும் இல்லை.',
    noPhoneSkipped: (name) => `${name} எண் இல்லை, அடுத்தவருக்கு செல்கிறேன்.`,
    remindAsk: 'அனுப்பலாமா?',
    remindSent: 'வாட்ஸ்அப் திறக்கிறேன்.',
    remindSkipped: 'சரி, அடுத்ததை பார்க்கலாம்.',
    ambiguousNames: (a, b) => `${a} அல்லது ${b}?`,
    newCustomerAsk: (name) => `புதிய வாடிக்கையாளரா? ${name} சேர்க்கலாமா?`,
    yesLabel: 'ஆமாம், சரி',
    noLabel: 'இல்லை, தவறு',
    sendLabel: 'அனுப்பு',
    skipLabel: 'வேண்டாம்',
    readbackUdhaar: (name, amt, dateText) => `${name}, ${amt}${dateText ? `, ${dateText}` : ''}. சரியா?`,
    readbackPayment: (name, amt, rem) => `${name}, ${amt} கிடைத்தது. பாக்கி ${rem}. சரியா?`,
    readbackFix: (name, amt, dateText) => `மாற்றம்: ${name}, ${amt}${dateText ? `, ${dateText}` : ''}. சரியா?`,
    summaryTotal: (total, today, top) => `மொத்த பாக்கி ${total}. இன்றைய கடன் ${today}. ${top}`,
    summaryCustomer: (name, bal, due) => `${name} பாக்கி ${bal}.${due ? ` ${due}` : ''}`,
    remindTemplate: (name, bal, days) =>
      `வணக்கம் ${name}, உங்கள் ${bal} கடன் ${days} நாட்களாக பாக்கி உள்ளது. தயவுசெய்து விரைவில் செலுத்தவும். நன்றி.`,
  },
  en: {
    langLabel: 'English',
    speakPrompt: 'Tap mic to speak',
    listening: 'Listening...',
    thinking: 'Understanding...',
    offlineBadge: 'Offline',
    onlineBadge: 'Online',
    homeTab: 'Home',
    ledgerTab: 'Ledger',
    testTab: 'Test',
    recentEntries: 'Last 5 entries',
    totalOutstanding: 'Total due',
    overdueCount: 'Overdue',
    todayUdhaar: 'Today udhaar',
    daysLate: (d) => `${d}d late`,
    onTime: 'On time',
    noEntries: 'No entries yet',
    voiceSearchHint: 'Say customer name',
    clearFilter: 'Show all',
    tapToSpeak: 'Speak',
    lowConfidence: 'Please speak a bit closer.',
    tryAgain: 'Please say that again.',
    cancelled: 'Okay, cancelled.',
    discarded: 'Okay, say it again.',
    savedChimeMsg: 'Saved.',
    askAmount: 'How much?',
    askCustomer: 'Whose name?',
    askConfirmAgain: 'Did not catch that. Say Yes or No.',
    highValueConfirm: (words) => `${words}. Are you sure?`,
    amountOutOfRange: 'Amount too large or invalid. Say again.',
    networkWeak: 'Network is weak, please try again.',
    noOverdue: 'No overdue customers right now.',
    noPhoneSkipped: (name) => `No phone number for ${name}, skipping.`,
    remindAsk: 'Send reminder?',
    remindSent: 'Opening WhatsApp.',
    remindSkipped: 'Skipped, moving to next.',
    ambiguousNames: (a, b) => `${a} or ${b}?`,
    newCustomerAsk: (name) => `New customer? Should I add ${name}?`,
    yesLabel: 'Yes, correct',
    noLabel: 'No, wrong',
    sendLabel: 'Send',
    skipLabel: 'Skip',
    readbackUdhaar: (name, amt, dateText) => `${name}, ${amt}${dateText ? `, ${dateText}` : ''}. Correct?`,
    readbackPayment: (name, amt, rem) => `${name}, received ${amt}. Balance ${rem}. Correct?`,
    readbackFix: (name, amt, dateText) => `Updated: ${name}, ${amt}${dateText ? `, ${dateText}` : ''}. Correct?`,
    summaryTotal: (total, today, top) => `Total due is ${total}. Today new udhaar ${today}. ${top}`,
    summaryCustomer: (name, bal, due) => `${name} owes ${bal}.${due ? ` ${due}` : ''}`,
    remindTemplate: (name, bal, days) =>
      `Namaste ${name}, your udhaar of ${bal} is overdue by ${days} days. Please clear it soon. Thank you.`,
  },
};

export function getPhrases(lang: LangCode): PhraseSet {
  return PHRASES[lang] ?? PHRASES.hi;
}

export function getBcp47ForLang(lang: LangCode): string {
  switch (lang) {
    case 'kn':
      return 'kn-IN';
    case 'hi':
      return 'hi-IN';
    case 'mr':
      return 'mr-IN';
    case 'ta':
      return 'ta-IN';
    default:
      return 'en-IN';
  }
}

export function mapBcp47ToLang(code?: string | null): LangCode {
  if (!code) return 'hi';
  const lower = code.toLowerCase();
  if (lower.startsWith('kn')) return 'kn';
  if (lower.startsWith('mr')) return 'mr';
  if (lower.startsWith('ta')) return 'ta';
  if (lower.startsWith('en')) return 'en';
  return 'hi';
}
