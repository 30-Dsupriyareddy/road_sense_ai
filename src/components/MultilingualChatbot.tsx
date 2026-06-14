import React, { useState, useRef, useEffect } from 'react';
import { 
  MessageCircle, 
  X, 
  Send, 
  Languages, 
  Loader2, 
  Sparkles, 
  Bot, 
  User, 
  Check, 
  AlertCircle, 
  HelpCircle, 
  TrendingUp, 
  ArrowRight,
  MapPin,
  Coins,
  RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  message: string;
  timestamp: number;
}

interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
}

const LANGUAGES: LanguageOption[] = [
  { code: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳' },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳' },
  { code: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳' },
  { code: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳' },
  { code: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', flag: '🇮🇳' },
  { code: 'en-IN', name: 'English', nativeName: 'English', flag: '🇬🇧' },
];

const UI_TRANSLATIONS: Record<string, {
  headerTitle: string;
  headerSub: string;
  typingText: string;
  askHeader: string;
  autofillButton: string;
  placeholderText: string;
  resetButton: string;
}> = {
  'hi-IN': {
    headerTitle: 'रोडसेंस साथी',
    headerSub: 'AI क्षेत्रीय सहायक',
    typingText: 'सोच रहा हूँ (Translating & Thinking)...',
    askHeader: 'पूछें (Quick FAQs & Enquiries)',
    autofillButton: 'शिकायत दर्ज करें (Translate & Fill Report)',
    placeholderText: 'संदेश लिखें (Write Message)...',
    resetButton: 'रीसेट'
  },
  'te-IN': {
    headerTitle: 'రోడ్‌సెన్స్ సాథి',
    headerSub: 'AI ప్రాంతీయ సహాయకుడు',
    typingText: 'ఆలోచిస్తున్నాను (Translating & Thinking)...',
    askHeader: 'అడగండి (Quick FAQs & Enquiries)',
    autofillButton: 'ఫిర్యాదు నమోదు చేయండి (Translate & Fill Report)',
    placeholderText: 'సందేశం రాయండి (Write Message)...',
    resetButton: 'రీసెట్'
  },
  'ta-IN': {
    headerTitle: 'ரோடுசென்ஸ் சாதி',
    headerSub: 'AI வட்டார உறைவிடம்',
    typingText: 'யோசிக்கிறேன் (Translating & Thinking)...',
    askHeader: 'கேளுங்கள் (Quick FAQs & Enquiries)',
    autofillButton: 'புகார் அளிக்கவும் (Translate & Fill Report)',
    placeholderText: 'செய்தி எழுதவும் (Write Message)...',
    resetButton: 'மீட்டமை'
  },
  'kn-IN': {
    headerTitle: 'ರೋಡ್‌ಸೆನ್ಸ್ ಸಾಥಿ',
    headerSub: 'AI ಪ್ರಾದೇಶಿಕ ಸಹಾಯಕ',
    typingText: 'ಯೋಚಿಸುತ್ತಿದ್ದೇನೆ (Translating & Thinking)...',
    askHeader: 'ಕೇಳಿ (Quick FAQs & Enquiries)',
    autofillButton: 'ದೂರು ದಾಖಲಿಸಿ (Translate & Fill Report)',
    placeholderText: 'ಸಂದೇಶ ಬರೆಯಿರಿ (Write Message)...',
    resetButton: 'ಮರುಹೊಂದಿಸಿ'
  },
  'ml-IN': {
    headerTitle: 'റോഡ്സെൻസ് സഹായി',
    headerSub: 'AI റീജിയണൽ അസിസ്റ്റന്റ്',
    typingText: 'ചിന്തിക്കുന്നു (Translating & Thinking)...',
    askHeader: 'ചോദിക്കുക (Quick FAQs & Enquiries)',
    autofillButton: 'പരാതി നൽകുക (Translate & Fill Report)',
    placeholderText: 'സന്ദേശമെഴുതുക (Write Message)...',
    resetButton: 'റീസെറ്റ് ചെയ്യുക'
  },
  'en-IN': {
    headerTitle: 'RoadSense Companion',
    headerSub: 'AI REGIONAL ASSISTANT',
    typingText: 'Thinking & translating...',
    askHeader: 'Quick FAQs & Enquiries',
    autofillButton: 'Fill Report Form via AI',
    placeholderText: 'Write a message in English or regional language...',
    resetButton: 'Reset Chat'
  }
};

interface MultilingualChatbotProps {
  issues?: any[];
  onAutofill?: (details: {
    description: string;
    category?: 'pothole' | 'waste' | 'drainage' | 'hazard';
    severity?: 'low' | 'medium' | 'high';
  }) => void;
  onNavigateToTab?: (tab: string) => void;
}

export default function MultilingualChatbot({ issues = [], onAutofill, onNavigateToTab }: MultilingualChatbotProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [selectedLang, setSelectedLang] = useState<string>('te-IN');
  const [inputMessage, setInputMessage] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Initial greeting depending on the language selected
  useEffect(() => {
    const greetingMap: Record<string, string> = {
      'hi-IN': 'नमस्ते! मैं आपका रोडसेंस साथी हूँ। मैं शिकायत दर्ज करने, आपके सबमिशन की स्थिति जाँचने या यहाँ रोडसेंस सिक्कों (coins) के बारे में प्रश्नों के उत्तर देने में आपकी सहायता कर सकता हूँ। आज मैं आपकी क्या सेवा करूँ?',
      'te-IN': 'నమస్తే! నేను మీ రోడ్‌సెన్స్ సాథిని. రిపోర్టు ఫైల్ చేయడానికైనా, మీ ఫిర్యాదుల స్థితి కనుక్కోవడానికైనా, కాయిన్స్ గురించి తెలుసుకోవడానికైనా నేను ఇక్కడ సహాయం చేస్తాను. ఎలా సహాయపడగలను?',
      'ta-IN': 'வணக்கம்! நான் உங்கள் ரோடுசென்ஸ் Companion. புகார் பதிவு செய்ய, உங்களின் தற்போதைய புகாரின் நிலையை அறிய அல்லது ரோட்சென்ஸ் நாணயங்கள் பற்றிய சந்தேகங்களுக்கு நான் உதவ முடியும். நான் உங்களுக்கு எவ்வாறு உதவ வேண்டும்?',
      'kn-IN': 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ರೋಡ್‌ಸೆನ್ಸ್ ಸಾಥಿ. ಹೊಸ ದೂರು ದಾಖಲಿಸಲು, ನಿಮ್ಮ ಹಳೆಯ ದೂರುಗಳ ಸ್ಟೇಟಸ್ ತಿಳಿಯಲು ಅಥವಾ ರೋಡ್‌ಸೆನ್ಸ್ ಕಾಯಿನ್‌ಗಳ ಪ್ರಯೋಜನಗಳ ಬಗ್ಗೆ ಸಹಾಯ ಮಾಡಲು ನಾನು ಇಲ್ಲಿದ್ದೇನೆ. ನಿಮಗೆ ಏನು ಬೇಕು ಹೇಳಿ?',
      'ml-IN': 'നമസ്കാരം! ഞാൻ നിങ്ങളുടെ റോഡ്സെൻസ് സഹായിയാണ്. പുതിയ പരാതികൾ രജിസ്റ്റർ ചെയ്യാനും, അതിന്റെ സ്റ്റാറ്റസ് അറിയാനും, റോഡ്സെൻസ് കോയിനുകളെ കുറിച്ച് ചോദിക്കാനും ഞാൻ സഹായിക്കാം. എന്താണ് സഹായിക്കേണ്ടത്?',
      'en-IN': 'Hello! I am your RoadSense companion. I can assist you with registering complaints, checking the status of submittals, or answering questions on rewards and coins. How may I support you today?'
    };

    const initialText = greetingMap[selectedLang] || greetingMap['en-IN'];
    setMessages([
      {
        id: 'initial',
        role: 'model',
        message: initialText,
        timestamp: Date.now()
      }
    ]);
  }, [selectedLang]);

  // Scroll to bottom when messages list changes
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping]);

  const activeLang = LANGUAGES.find(l => l.code === selectedLang) || LANGUAGES[0];
  const translations = UI_TRANSLATIONS[selectedLang] || UI_TRANSLATIONS['te-IN'];

  const handleResetChat = () => {
    setErrorMessage(null);
    setInputMessage('');
    
    const greetingMap: Record<string, string> = {
      'hi-IN': 'नमस्ते! मैं आपका रोडसेंस साथी हूँ। मैं शिकायत दर्ज करने, आपके सबमिशन की स्थिति जाँचने या यहाँ रोडसेंस सिक्कों (coins) के बारे में प्रश्नों के उत्तर देने में आपकी सहायता कर सकता हूँ। आज मैं आपकी क्या सेवा करूँ?',
      'te-IN': 'నమస్తే! నేను మీ రోడ్‌సెన్స్ సాథిని. రిపోర్టు ఫైల్ చేయడానికైనా, మీ ఫిర్యాదుల స్థితి కనుక్కోవడానికైనా, కాయిన్స్ గురించి తెలుసుకోవడానికైనా నేను ఇక్కడ సహాయం చేస్తాను. ఎలా సహాయపడగలను?',
      'ta-IN': 'வணக்கம்! நான் உங்கள் ரோடுசென்ஸ் Companion. புகார் பதிவு செய்ய, உங்களின் தற்போதைய புகாரின் நிலையை அறிய அல்லது ரோட்சென்ஸ் நாணயங்கள் பற்றிய சந்தேகங்களுக்கு நான் உதவ முடியும். நான் உங்களுக்கு எவ்வாறு உதவ வேண்டும்?',
      'kn-IN': 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ರೋಡ್‌ಸೆನ್ಸ್ ಸಾಥಿ. ಹೊಸ ದೂರು ದಾಖಲಿಸಲು, ನಿಮ್ಮ ಹಳೆಯ ದೂರುಗಳ ಸ್ಟೇಟಸ್ ತಿಳಿಯಲು ಅಥವಾ ರೋಡ್‌ಸೆನ್ಸ್ ಕಾಯಿನ್ಸ್‌ಗಳ ಪ್ರಯೋಜನಗಳ ಬಗ್ಗೆ ಸಹಾಯ ಮಾಡಲು ನಾನು ಇಲ್ಲಿದ್ದೇನೆ. ನಿಮಗೆ ಏನು ಬೇಕಿ ಹೇಳಿ?',
      'ml-IN': 'നമസ്കാരം! ഞാൻ നിങ്ങളുടെ റോഡ്സെൻസ് സഹായിയാണ്. പുതിയ പരാതികൾ രജിസ്റ്റർ ചെയ്യാനും, അതിന്റെ സ്റ്റാറ്റസ് അറിയാനും, റോഡ്സെൻസ് കോയിനുകളെ കുറിച്ച് ചോദിക്കാനും ഞാൻ സഹായിക്കാം. എന്താണ് സഹായിക്കേണ്ടത്?',
      'en-IN': 'Hello! I am your RoadSense companion. I can assist you with registering complaints, checking the status of submittals, or answering questions on rewards and coins. How may I support you today?'
    };

    const initialText = greetingMap[selectedLang] || greetingMap['en-IN'];
    setMessages([
      {
        id: 'initial',
        role: 'model',
        message: initialText,
        timestamp: Date.now()
      }
    ]);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const chatText = (textToSend || inputMessage).trim();
    if (!chatText) return;

    // Reset input box if sending text from input box
    if (!textToSend) {
      setInputMessage('');
    }

    setErrorMessage(null);

    // Append user message
    const userMsg: ChatMessage = {
      id: Math.random().toString(),
      role: 'user',
      message: chatText,
      timestamp: Date.now(),
    };
    setMessages(prev => [...prev, userMsg]);
    setIsTyping(true);

    try {
      // Map prior messages into lightweight history for Gemini server
      const chatHistory = messages
        .filter(m => m.id !== 'initial') // Skip greeting to optimize system instruction density
        .map(m => ({
          role: m.role,
          message: m.message
        }));

      const response = await fetch('/api/sarvam/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: chatText,
          languageCode: selectedLang,
          chatHistory,
          issues: issues // Pass live issues context for status lookups!
        })
      });

      if (!response.ok) {
        throw new Error('Failed to reach AI companion server pipeline.');
      }

      const data = await response.json();
      if (data.success && data.reply) {
        setMessages(prev => [...prev, {
          id: Math.random().toString(),
          role: 'model',
          message: data.reply,
          timestamp: Date.now()
        }]);
      } else {
        throw new Error(data.error || 'Server rejected response creation.');
      }
    } catch (err: any) {
      console.error('Chat error:', err);
      setErrorMessage(err.message || 'Error communicating with companion. Please try again.');
    } finally {
      setIsTyping(false);
    }
  };

  // Predefined FAQ Prompt chips mapping to language selected
  const getPromptChips = () => {
    const promptMap: Record<string, { label: string; text: string }[]> = {
      'hi-IN': [
        { label: 'शिकायत स्थिति', text: 'मेरे पास सबमिट की गई शिकायतों की वर्तमान स्थिति क्या है?' },
        { label: 'सिक्के कैसे कमाएं?', text: 'मैं रोडसेंस सिक्के (RoadSense Coins) कैसे कमा सकता हूँ?' },
        { label: 'पुरस्कार क्या हैं?', text: 'मैं अर्जित किए गए सिक्कों को किस प्रकार भुना सकता हूँ?' },
        { label: 'शिकायत कैसे दर्ज करें?', text: 'मैं टूटी सड़क या कचरे की समस्या ऑनलाइन कैसे रिपोर्ट करूँ?' }
      ],
      'te-IN': [
        { label: 'ఫిర్యాదు స్టేటస్', text: 'నా ఫిర్యాదుల యొక్క ప్రస్తుత స్థితి (status) ఏమిటి?' },
        { label: 'కాయిన్స్ ఎలా పొందాలి?', text: 'నేను రోడ్‌సెన్స్ కాయిన్స్ ఏ విధంగా సంపాదించాలి?' },
        { label: 'రివార్డుల వివరాలు', text: 'నాయొక్క రోడ్‌సెన్స్ కాయిన్స్‌ను రీడీమ్ చేయడం ఎలా?' },
        { label: 'సమस्या నివేదించండి', text: 'రోడ్లపై గుంత లేదా మురుగునీటి సమస్యను రిపోర్టు చేయడం ఎలా?' }
      ],
      'ta-IN': [
        { label: 'புகார் நிலை', text: 'எனது புகார்களின் தற்போதைய நிலை (status) என்ன?' },
        { label: 'நாணயங்கள் பெற', text: 'ரோட்சென்ஸ் நாணயங்களை நான் எவ்வாறு சம்பாதிப்பது?' },
        { label: 'பரிசுகள் என்னென்ன?', text: 'சேமித்த நாணயங்களை நான் எங்கு பயன்படுத்தலாம்?' },
        { label: 'புதிய புகார்', text: 'சேதமடைந்த சாலை அல்லது குப்பை குவியல் பற்றி புகார் செய்வது எப்படி?' }
      ],
      'kn-IN': [
        { label: 'ದೂರುಗಳ ಸ್ಟೇಟಸ್', text: 'ನನ್ನ ದೂರುಗಳ ಪ್ರಸ್ತುತ ಸ್ಟೇटಸ್ ಏನಾಗಿದೆ?' },
        { label: 'ಕಾಯಿನ್ ಸಂಪಾದನೆ', text: 'ನಾನು ರೋಡ್‌ಸೆನ್ಸ್ ಕಾಯಿನ್‌ಗಳನ್ನು ಹೇಗೆ ಗಳಿಸುವುದು?' },
        { label: 'ರಿಡೀಮ್ ವಿವರಗಳು', text: 'ಗಳಿಸಿದ ಕಾಯಿನ್‌ಗಳನ್ನು ನಾನು ಯಾವ ಸುಲಭ ಸೌಲಭ्यಗಳಿಗಾಗಿ ರಿಡೀಮ್ ಮಾಡಬಹುದು?' },
        { label: 'ದುರಸ್ತಿ ವರದಿ', text: 'ಗುಂಡಿ ಬಿದ್ದಿರುವ ರಸ್ತೆಯನ್ನು ಫೋಟೋ ಮೂಲಕ ದೂರು ಕೊಡುವುದು ಹೇಗೆ?' }
      ],
      'ml-IN': [
        { label: 'പരാതി സ്റ്റാറ്റസ്', text: 'എന്റെ പരാതികളുടെ ഇപ്പോഴത്തെ സ്റ്റാറ്റസ് എന്താണ്?' },
        { label: 'കോയിൻ നേടാൻ', text: 'റോഡ്സെൻസ് കോയിനുകൾ ഞാൻ എങ്ങനെയാണ് നേടേണ്ടത്?' },
        { label: 'ലഭ്യമായ സമ്മാനങ്ങൾ', text: 'സമ്പാദിച്ച കോയിനുകൾ ഉപയോഗിച്ച് എന്തൊക്കെ വാങ്ങാം?' },
        { label: 'പരാതി കൊടുക്കണം', text: 'ഒരു പൊട്ടിപ്പൊളിഞ്ഞ റോഡ് അല്ലെങ്കിൽ മാലിന്യക്കൂമ്പാരം റിപ്പോർട്ട് ചെയ്യേണ്ടത് എങ്ങനെയാണ്?' }
      ],
      'en-IN': [
        { label: 'Check Status', text: 'What is the status of active complaints in my ward?' },
        { label: 'How to earn Coins?', text: 'How do I earn RoadSense coins by assisting?' },
        { label: 'View Rewards FAQ', text: 'What rewards can I redeem my coins for?' },
        { label: 'Registration Help', text: 'How do I register a pothole or rubbish spill online?' }
      ]
    };

    return promptMap[selectedLang] || promptMap['en-IN'];
  };

  const handleAutofillTrigger = () => {
    // Attempt to extract details using recent chatbot content or guide user
    const lastBotMessage = [...messages].reverse().find(m => m.role === 'model' && m.id !== 'initial');
    if (lastBotMessage && onAutofill) {
      // Find possible keywords or forward prompt transcript summary directly to report form
      const lower = lastBotMessage.message.toLowerCase();
      let category: 'pothole' | 'waste' | 'drainage' | 'hazard' | undefined;
      let severity: 'low' | 'medium' | 'high' | undefined;

      if (lower.includes('pothole') || lower.includes('पथोल') || lower.includes('सड़क') || lower.includes('గుంత')) category = 'pothole';
      else if (lower.includes('drain') || lower.includes('पानी') || lower.includes('नाला') || lower.includes('మురుగు')) category = 'drainage';
      else if (lower.includes('waste') || lower.includes('कचरा') || lower.includes('कूड़ा') || lower.includes('చెత్త') || lower.includes('garbage')) category = 'waste';
      else if (lower.includes('hazard') || lower.includes('बिजली') || lower.includes('तार') || lower.includes('streetlight')) category = 'hazard';

      if (lower.includes('high') || lower.includes('severe') || lower.includes('गंभीर') || lower.includes('തീവ്രമായ')) severity = 'high';
      else if (lower.includes('low') || lower.includes('हल्का') || lower.includes('ಕಡಿಮೆ')) severity = 'low';
      else severity = 'medium';

      onAutofill({
        description: lastBotMessage.message,
        category,
        severity
      });

      if (onNavigateToTab) {
        onNavigateToTab('report');
      }

      // Close chatbot window for flawless UI transition
      setIsOpen(false);
    } else {
      // Just take user to registration page
      if (onNavigateToTab) {
        onNavigateToTab('report');
        setIsOpen(false);
      }
    }
  };

  return (
    <>
      {/* Floating Action Launch Button */}
      <div className="fixed bottom-24 md:bottom-6 right-6 z-50">
        <motion.button
          id="companion-chat-toggle"
          title="Open AI Companion Chatbot"
          onClick={() => setIsOpen(!isOpen)}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className={cn(
            "w-14 h-14 rounded-full flex items-center justify-center text-white cursor-pointer shadow-xl transition-all relative border border-white/20",
            isOpen 
              ? "bg-slate-800 hover:bg-slate-900" 
              : "bg-gradient-to-tr from-saffron via-amber-500 to-indian-green hover:shadow-saffron-glow"
          )}
        >
          {isOpen ? (
            <X className="w-6 h-6" />
          ) : (
            <>
              <MessageCircle className="w-6 h-6" />
              <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-rose-500 border border-white"></span>
              </span>
            </>
          )}
        </motion.button>
      </div>

      {/* Floating Chat Panel overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="multilingual-chatbot-panel"
            initial={{ opacity: 0, scale: 0.9, y: 50 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 50 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className="fixed bottom-40 md:bottom-24 right-4 md:right-6 w-[360px] md:w-[410px] h-[580px] bg-white rounded-3xl border border-slate-100 shadow-2xl z-50 flex flex-col overflow-hidden"
          >
            {/* Header with tricolor border element & language selector */}
            <div className="relative p-4 bg-slate-900 text-white flex items-center justify-between">
              {/* Saffron/Green line top banner */}
              <div className="absolute top-0 left-0 right-0 h-1 flex">
                <div className="flex-1 bg-saffron" />
                <div className="flex-1 bg-white" />
                <div className="flex-1 bg-indian-green" />
              </div>

              <div className="flex items-center gap-2.5 mt-1">
                <div className="p-1.5 bg-saffron-light/10 text-saffron border border-saffron/20 rounded-xl">
                  <Bot className="w-5 h-5 text-saffron" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight">{translations.headerTitle}</h3>
                  <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">{translations.headerSub}</p>
                </div>
              </div>

              {/* Controls Panel (Language switcher + Reset button) */}
              <div className="flex items-center gap-1.5 shrink-0">
                {/* Language switcher drop down */}
                <div className="relative flex items-center gap-1 bg-white/10 hover:bg-white/15 transition-all text-xs border border-white/5 rounded-xl px-2.5 py-1.5 cursor-pointer">
                  <Languages className="w-3.5 h-3.5 text-saffron" />
                  <span className="font-semibold text-slate-100">{activeLang.flag} {activeLang.name}</span>
                  <select
                    value={selectedLang}
                    onChange={(e) => setSelectedLang(e.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer text-black"
                    title="Choose Spoken Language"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code} className="text-black text-xs">
                        {lang.flag} {lang.name} ({lang.nativeName})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Reset Chat button */}
                <button
                  type="button"
                  onClick={handleResetChat}
                  title={translations.resetButton}
                  className="p-1.5 bg-white/10 hover:bg-rose-600/25 hover:text-rose-300 text-slate-200 border border-white/5 hover:border-rose-500/20 rounded-xl flex items-center gap-1 cursor-pointer transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="text-[10px] font-bold hidden sm:inline">{translations.resetButton}</span>
                </button>
              </div>
            </div>

            {/* Quick-Change Language Selection Bar */}
            <div className="bg-slate-850 shrink-0 border-b border-slate-800 bg-slate-900 border-t border-slate-800 p-2.5 px-3 flex flex-col gap-1.5">
              <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider select-none">
                Select Chat Language (తెలుగు, हिंदी, English etc.):
              </span>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin scrollbar-thumb-slate-700">
                {LANGUAGES.map((lang) => {
                  const isSelected = selectedLang === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setSelectedLang(lang.code)}
                      className={cn(
                        "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all border shrink-0 cursor-pointer duration-150",
                        isSelected
                          ? "bg-amber-500 text-slate-950 border-amber-400 shadow-sm"
                          : "bg-slate-800 hover:bg-slate-700/80 border-slate-700/60 text-slate-300 hover:text-white"
                      )}
                    >
                      <span>{lang.flag}</span>
                      <span>{lang.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Warning banner if error matches */}
            {errorMessage && (
              <div className="bg-rose-50 border-b border-rose-100 p-2.5 text-rose-600 text-[11px] font-medium flex gap-1.5 items-center">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <p className="line-clamp-1">{errorMessage}</p>
              </div>
            )}

            {/* Messages Content scroll body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/70 grid-bg">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex gap-2.5 max-w-[85%]",
                    msg.role === 'user' ? "ml-auto flex-row-reverse" : "mr-auto"
                  )}
                >
                  {/* Icon Avatar */}
                  <div className={cn(
                    "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border text-[11px]",
                    msg.role === 'user' 
                      ? "bg-slate-900 border-slate-800 text-white" 
                      : "bg-[#eff1fc] border-[#d8dbf8] text-indigo-700"
                  )}>
                    {msg.role === 'user' ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                  </div>

                  {/* Message Bubble box */}
                  <div className="space-y-1">
                    <div className={cn(
                      "p-3 rounded-2xl text-xs leading-relaxed font-semibold shadow-sm",
                      msg.role === 'user'
                        ? "bg-slate-900 text-white rounded-tr-none"
                        : "bg-white text-slate-800 border border-slate-100 rounded-tl-none whitespace-pre-wrap"
                    )}>
                      {msg.message}
                    </div>
                    <span className={cn(
                      "text-[9px] text-slate-400 font-medium block",
                      msg.role === 'user' && "text-right"
                    )}>
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))}

              {/* Loader indicator */}
              {isTyping && (
                <div className="flex gap-2.5 max-w-[85%] mr-auto">
                  <div className="w-7 h-7 rounded-lg bg-[#eff1fc] border border-[#d8dbf8] flex items-center justify-center text-indigo-700 shrink-0 animate-pulse">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                  <div className="bg-white border border-slate-100 p-3 rounded-2xl rounded-tl-none text-xs flex items-center gap-2 text-slate-500 shadow-sm">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-saffron" />
                    <span>{translations.typingText}</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Actions and Prompt chips */}
            <div className="bg-white border-t border-slate-100 p-3 space-y-2">
              <div className="flex gap-1.5 items-center text-[10px] text-slate-400 font-extrabold uppercase tracking-wider">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>{translations.askHeader}</span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pb-1">
                {getPromptChips().map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isTyping}
                    onClick={() => handleSendMessage(chip.text)}
                    className="bg-slate-50 border border-slate-100 hover:bg-slate-100/50 hover:border-slate-200 text-[#138808] hover:text-indian-green px-2.5 py-1.5 rounded-xl text-[10px] font-bold transition-all cursor-pointer disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Registration transfer button if we got contextual response */}
              {messages.length > 1 && (
                <div className="pt-2 border-t border-slate-50 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutofillTrigger}
                    className="w-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[10px] py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {translations.autofillButton}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Input Message bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="bg-slate-50 border-t border-slate-100 p-3 flex gap-2 items-center"
            >
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                disabled={isTyping}
                placeholder={`${activeLang.flag} ${translations.placeholderText}`}
                className="flex-1 bg-white border border-slate-100 focus:border-saffron/40 focus:outline-none rounded-2xl px-3.5 py-2.5 text-xs font-semibold placeholder:text-slate-400 text-slate-800"
              />
              <button
                type="submit"
                disabled={isTyping || !inputMessage.trim()}
                className="p-2.5 bg-slate-900 border border-slate-800 text-white rounded-2xl hover:bg-slate-800 disabled:opacity-30 disabled:grayscale transition-all cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
