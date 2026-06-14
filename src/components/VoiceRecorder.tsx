import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Trash2, Play, Pause, Loader2, Sparkles, AlertCircle, Languages, Check, ArrowRight, Volume2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

// Language configuration
interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
}

const LANGUAGES: LanguageOption[] = [
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳' },
  { code: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳' },
  { code: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳' },
  { code: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳' },
  { code: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', flag: '🇮🇳' },
  { code: 'en-IN', name: 'English', nativeName: 'English', flag: '🇬🇧' },
];

interface VoiceRecorderProps {
  onApplyDetails?: (details: {
    description: string;
    category: 'pothole' | 'waste' | 'drainage' | 'hazard';
    severity: 'low' | 'medium' | 'high';
    tags: string[];
    originalTranscript?: string;
  }) => void;
  className?: string;
}

export default function VoiceRecorder({ onApplyDetails, className }: VoiceRecorderProps) {
  const [selectedLang, setSelectedLang] = useState<string>('hi-IN');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  // Result States
  const [originalTranscript, setOriginalTranscript] = useState<string>('');
  const [translatedTranscript, setTranslatedTranscript] = useState<string>('');
  const [extractedData, setExtractedData] = useState<{
    category: 'pothole' | 'waste' | 'drainage' | 'hazard';
    description: string;
    severity: 'low' | 'medium' | 'high';
    tags: string[];
  } | null>(null);

  // Fallbacks & live recognition tracking for robust usage
  const [localTranscriptFallback, setLocalTranscriptFallback] = useState<string>('');
  const recognitionRef = useRef<any>(null);

  // References
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  // Ask for permission early on interactions
  const checkMicrophonePermission = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Clear stream right after checking permission
      stream.getTracks().forEach(track => track.stop());
      setHasPermission(true);
      setErrorMessage(null);
      return true;
    } catch (err: any) {
      console.error('Microphone permission denied:', err);
      setHasPermission(false);
      setErrorMessage('Microphone access is required to use speech submission. Please allow the audio permission in your browser.');
      return false;
    }
  };

  // Recording Timer effect
  useEffect(() => {
    if (isRecording) {
      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } else {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    }

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [isRecording]);

  // Clean up Audio URL when component unmounts
  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  const startRecording = async () => {
    setErrorMessage(null);
    setAudioBlob(null);
    setAudioUrl(null);
    audioChunksRef.current = [];
    setOriginalTranscript('');
    setTranslatedTranscript('');
    setExtractedData(null);
    setLocalTranscriptFallback('');

    const permitted = await checkMicrophonePermission();
    if (!permitted) return;

    // Initialize Web Speech Recognition if available
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = selectedLang;
        
        let finalTrans = '';
        rec.onresult = (event: any) => {
          let interimTrans = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalTrans += event.results[i][0].transcript + ' ';
            } else {
              interimTrans += event.results[i][0].transcript;
            }
          }
          const currentText = (finalTrans + interimTrans).trim();
          if (currentText) {
            setLocalTranscriptFallback(currentText);
          }
        };

        rec.onerror = (e: any) => {
          console.warn('Local Speech Recognition error:', e.error);
        };

        recognitionRef.current = rec;
        rec.start();
      } catch (e) {
        console.warn('SpeechRecognition start error:', e);
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // We want to record in standard format (webm or wav)
      let options = {};
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options = { mimeType: 'audio/webm;codecs=opus' };
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        options = { mimeType: 'audio/webm' };
      } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
        options = { mimeType: 'audio/ogg' };
      }

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        setAudioBlob(blob);
        
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        
        // Stop all tracks to release the hardware mic indicator light
        stream.getTracks().forEach(track => track.stop());
      };

      setRecordingSeconds(0);
      setIsRecording(true);
      mediaRecorder.start(250); // Slice data every 250ms
    } catch (err: any) {
      console.error('Failed to start recording:', err);
      setErrorMessage('Could not initialize audio device recorder. Please verify your microphone is connected.');
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.warn('Failed to stop local SpeechRecognition:', e);
      }
    }
  };

  const togglePlayback = () => {
    if (!audioElementRef.current) return;
    
    if (isPlaying) {
      audioElementRef.current.pause();
      setIsPlaying(false);
    } else {
      audioElementRef.current.play();
      setIsPlaying(true);
    }
  };

  const clearRecording = () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setOriginalTranscript('');
    setTranslatedTranscript('');
    setExtractedData(null);
    setErrorMessage(null);
    setRecordingSeconds(0);
    setIsPlaying(false);
    setLocalTranscriptFallback('');
  };

  // Convert blob to base64
  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        // Strip out metadata prefix (e.g. "data:audio/webm;codecs=opus;base64,")
        const base64Part = base64String.split(',')[1] || base64String;
        resolve(base64Part);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const submitAudioForSarvam = async () => {
    if (!audioBlob) return;
    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const base64Audio = await blobToBase64(audioBlob);

      const response = await fetch('/api/sarvam/transcribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          audio: base64Audio,
          languageCode: selectedLang,
          localTranscript: localTranscriptFallback,
          mimeType: audioBlob.type,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to analyze voice complaint');
      }

      const result = await response.json();
      
      if (result.success) {
        setOriginalTranscript(result.originalTranscript);
        setTranslatedTranscript(result.translatedTranscript);
        setExtractedData(result.extracted);
      } else {
        throw new Error(result.error || 'Server processing failed');
      }
    } catch (err: any) {
      console.error('Voice submission error:', err);
      setErrorMessage(err.message || 'Error occurred while communicating with Sarvam AI voice models.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApply = () => {
    if (extractedData && onApplyDetails) {
      onApplyDetails({
        ...extractedData,
        originalTranscript: originalTranscript,
      });
    }
  };

  const formatTimer = (secs: number): string => {
    const mm = Math.floor(secs / 60).toString().padStart(2, '0');
    const ss = (secs % 60).toString().padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const activeLang = LANGUAGES.find(l => l.code === selectedLang) || LANGUAGES[0];

  return (
    <div id="voice-recorder-module" className={cn("p-6 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-6", className)}>
      <div className="flex items-center justify-between border-b border-slate-50 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-rose-50 rounded-xl">
            <Mic className="w-5 h-5 text-rose-500" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800 tracking-tight">AI Multilingual Voice Report</h3>
            <p className="text-xs text-slate-400 font-medium">Record a complaint in regional languages</p>
          </div>
        </div>

        {/* Language selector badge or drop down */}
        <div className="relative group">
          <label className="sr-only">Spoken Language</label>
          <div className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100/80 transition-all border border-slate-100 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
            <Languages className="w-3.5 h-3.5 text-slate-400" />
            <span>{activeLang.flag} {activeLang.name}</span>
            <select
              value={selectedLang}
              onChange={(e) => setSelectedLang(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer"
              title="Select spoken language"
              disabled={isRecording || isProcessing}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.flag} {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl text-xs font-medium flex gap-2 items-start animate-fadeIn">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <p>{errorMessage}</p>
        </div>
      )}

      {/* Recording Screen */}
      <div className="flex flex-col items-center justify-center py-4 bg-slate-50/50 rounded-2xl border border-dashed border-slate-100">
        
        {/* Animated breathing visualizer */}
        {isRecording ? (
          <div className="relative flex items-center justify-center mb-6">
            <span className="absolute w-20 h-20 bg-rose-500/10 rounded-full animate-ping pointer-events-none" />
            <span className="absolute w-16 h-16 bg-rose-500/20 rounded-full animate-pulse pointer-events-none" />
            <div className="relative w-12 h-12 bg-rose-500 text-white rounded-full flex items-center justify-center shadow-lg shadow-rose-500/20">
              <Mic className="w-5 h-5 animate-pulse" />
            </div>
          </div>
        ) : audioUrl ? (
          <div className="relative flex items-center justify-center mb-6">
            <div className="w-12 h-12 bg-emerald-500 text-white rounded-full flex items-center justify-center shadow-md shadow-emerald-500/20 cursor-pointer hover:bg-emerald-600 transition-all" onClick={togglePlayback}>
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </div>
            {audioUrl && (
              <audio 
                ref={audioElementRef} 
                src={audioUrl} 
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                className="hidden" 
              />
            )}
          </div>
        ) : (
          <div className="relative flex items-center justify-center mb-6">
            <div 
              onClick={startRecording}
              className="w-12 h-12 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-full flex items-center justify-center transition-all cursor-pointer border border-rose-100"
              title="Start recording voice complaint"
            >
              <Mic className="w-5 h-5" />
            </div>
          </div>
        )}

        {/* Controls label and timer */}
        <div className="text-center space-y-1 w-full">
          {isRecording ? (
            <>
              <p className="text-sm font-bold text-rose-600">Recording Audio...</p>
              <p className="text-2xl font-black font-mono text-slate-800 tracking-wider">
                {formatTimer(recordingSeconds)}
              </p>
              {localTranscriptFallback && (
                <div className="max-w-[85%] mx-auto p-2.5 bg-rose-50/50 border border-rose-100 rounded-xl mt-2 animate-fadeIn">
                  <p className="text-[9px] text-rose-600/70 uppercase font-extrabold tracking-wider">Live Capturing ({activeLang.name})</p>
                  <p className="text-xs text-slate-700 italic font-medium line-clamp-2">"{localTranscriptFallback}"</p>
                </div>
              )}
              <button
                type="button"
                onClick={stopRecording}
                className="mt-3 flex items-center gap-1 mx-auto bg-red-600 hover:bg-red-700 text-white font-bold text-xs py-1.5 px-4 rounded-xl shadow-sm cursor-pointer transition-all"
              >
                <Square className="w-3 h-3 fill-white" />
                Stop Recording
              </button>
            </>
          ) : audioUrl ? (
            <div className="space-y-4 px-4 w-full">
              <div>
                <p className="text-sm font-bold text-slate-700">Audio Recorded successfully</p>
                <p className="text-xs text-slate-400 font-medium">Original Language: {activeLang.name}</p>
                {localTranscriptFallback && (
                  <p className="max-w-xs mx-auto text-xs text-slate-500 italic mt-1 bg-slate-50 p-2 rounded-lg border border-slate-100/60 line-clamp-2">
                    Draft: "{localTranscriptFallback}"
                  </p>
                )}
              </div>

              {/* Sound visual feedback */}
              <div className="flex gap-1 justify-center items-center h-4">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => (
                  <div 
                    key={i} 
                    className={cn(
                      "w-1 bg-emerald-400 rounded-full transition-all", 
                      isPlaying ? "animate-bounce" : "h-1.5"
                    )}
                    style={{ 
                      height: isPlaying ? `${Math.floor(Math.random() * 12) + 4}px` : '4px',
                      animationDelay: `${i * 0.15}s`
                    }}
                  />
                ))}
              </div>

              {/* Audio controls */}
              <div className="flex gap-3 justify-center">
                <button
                  type="button"
                  onClick={clearRecording}
                  disabled={isProcessing}
                  className="flex items-center gap-1.5 border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-800 font-bold text-xs py-2 px-3.5 rounded-xl cursor-pointer transition-all"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Discard
                </button>
                <button
                  type="button"
                  onClick={submitAudioForSarvam}
                  disabled={isProcessing}
                  className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs py-2 px-4 rounded-xl shadow-sm cursor-pointer transition-all disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Processing Voice...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                      Submit to AI Voice Engine
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="px-6 space-y-4 w-full">
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-600">No voice recorded yet</p>
                <p className="text-[10px] text-slate-400 font-medium max-w-xs leading-relaxed mx-auto">
                  Click the microphone icon, say what is damaged in Telugu, Hindi, Tamil, Kannada, Malayalam, or English, and we will extract the details!
                </p>
              </div>

              {/* Direct typing fallback for easy sandbox demo */}
              <div className="pt-3 border-t border-slate-100/80 flex flex-col items-center gap-2">
                <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">
                  Or input regional text directly to verify the translation
                </span>
                <div className="flex gap-2 w-full max-w-sm mx-auto">
                  <input
                    type="text"
                    value={localTranscriptFallback}
                    onChange={(e) => setLocalTranscriptFallback(e.target.value)}
                    placeholder="e.g. सड़क पर बड़ा गड्ढा है..."
                    className="flex-1 bg-white border border-slate-200 focus:border-indigo-400 focus:outline-none rounded-xl px-3 py-1.5 text-xs text-slate-800 font-semibold"
                  />
                  <button
                    type="button"
                    disabled={!localTranscriptFallback.trim()}
                    onClick={async () => {
                      // Set dummy minor audio blob to satisfy submit checks
                      const dummyBlob = new Blob([new Uint8Array(44)], { type: 'audio/wav' });
                      setAudioBlob(dummyBlob);
                      setAudioUrl('dummy');
                      // Wait a Tick for state update then trigger submission!
                      setTimeout(() => {
                        submitAudioForSarvam();
                      }, 100);
                    }}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-30 disabled:grayscale font-bold text-[10px] px-3.5 py-1.5 rounded-xl transition-all cursor-pointer shadow-sm cursor-pointer"
                  >
                    Quick-Fulfill
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Results panel */}
      <AnimatePresence>
        {(originalTranscript || translatedTranscript || extractedData) && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden space-y-4 border-t border-slate-50 pt-4"
          >
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
              Sarvam Voice Analysis output
            </h4>

            {originalTranscript && (
              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-100 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                  <Languages className="w-3 h-3 text-indigo-400" /> Original language text ({activeLang.name})
                </span>
                <p className="text-sm font-semibold text-slate-800 italic leading-relaxed">
                  "{originalTranscript}"
                </p>
              </div>
            )}

            {translatedTranscript && selectedLang !== 'en-IN' && (
              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-100 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                  <Volume2 className="w-3 h-3 text-emerald-400" /> English translated version (for Municipal Team)
                </span>
                <p className="text-sm font-semibold text-slate-800 leading-relaxed">
                  "{translatedTranscript}"
                </p>
              </div>
            )}

            {extractedData && (
              <div className="border border-emerald-100/80 bg-emerald-50/10 p-4 rounded-xl space-y-4">
                <div className="flex flex-wrap gap-2">
                  <span className={cn(
                    "text-[10px] font-bold uppercase px-2 py-1 rounded-md border",
                    extractedData.category === 'pothole' && "bg-amber-50 border-amber-200 text-amber-700",
                    extractedData.category === 'waste' && "bg-purple-50 border-purple-200 text-purple-700",
                    extractedData.category === 'drainage' && "bg-blue-50 border-blue-200 text-blue-700",
                    extractedData.category === 'hazard' && "bg-rose-50 border-rose-200 text-rose-700"
                  )}>
                    Category: {extractedData.category}
                  </span>
                  <span className={cn(
                    "text-[10px] font-bold uppercase px-2 py-1 rounded-md border",
                    extractedData.severity === 'low' && "bg-green-50 border-green-200 text-green-700",
                    extractedData.severity === 'medium' && "bg-amber-50 border-amber-200 text-amber-700",
                    extractedData.severity === 'high' && "bg-red-50 border-red-200 text-red-700"
                  )}>
                    Severity: {extractedData.severity}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Extracted AI Summary</p>
                  <p className="text-xs font-semibold text-slate-700 leading-relaxed">
                    {extractedData.description}
                  </p>
                </div>

                {extractedData.tags && extractedData.tags.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Tags</p>
                    <div className="flex flex-wrap gap-1.5">
                      {extractedData.tags.map((tag, idx) => (
                        <span key={idx} className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-[9px] font-bold border border-slate-200/50">
                          #{tag.replace(/\s+/g, '_').toLowerCase()}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {onApplyDetails && (
                  <button
                    type="button"
                    onClick={handleApply}
                    className="w-full mt-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-white font-bold text-xs py-2 px-4 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Auto-Fill Registration Form
                    <ArrowRight className="w-3 h-3 ml-0.5" />
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
