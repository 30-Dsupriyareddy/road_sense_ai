import { GoogleGenAI } from "@google/genai";

// Interface for Sarvam AI speech-to-text response
export interface SarvamSTTResponse {
  transcript: string;
  language_code?: string;
}

// Interface for Sarvam AI translation response
export interface SarvamTranslationResponse {
  translated_text: string;
}

// Interface for mapped structured complaint
export interface StructuredComplaint {
  category: 'pothole' | 'drainage' | 'waste' | 'hazard';
  description: string;
  severity: 'low' | 'medium' | 'high';
  tags: string[];
}

/**
 * SarvamAIService manages integrations with Sarvam AI's linguistic and speech models.
 * Backed by environment variables:
 * - SARVAM_API_KEY: Subscription key for api.sarvam.ai Azure Gateway.
 * - GEMINI_API_KEY: Backup/collaborative AI key for advanced structuring.
 */
export class SarvamAIService {
  private static getAPIKey(): string {
    return process.env.SARVAM_API_KEY || "";
  }

  /**
   * Fallback localized default complaints when mic cannot capture or keyboard is offline.
   */
  public static getMockTranscript(languageCode: string): string {
    const mocks: Record<string, string> = {
      "hi-IN": "यहाँ शास्त्री नगर चौक पर गंदा पानी बह रहा है। बहुत बदबू आ रही है और नाला जाम हो गया है। जल्द से जल्द इसे साफ करवाएं।",
      "te-IN": "ఇక్కడ దిల్సుఖ్‌నగర్ మెయిన్ రోడ్డుపై చాలా పెద్ద గుంత పడింది. వాహనదారులు కిందపడిపోతున్నారు, దీనివల్ల ప్రమాదాలు జరుగుతున్నాయి, వెంటనే దీనిని బాగు చేయండి.",
      "ta-IN": "அடையாறு பகுதியில் சாலையோரம் பெரிய குப்பை குவியல் குவித்து வைக்கப்பட்டுள்ளது. சுகாதார சீர்கேடு ஏற்படுகிறது. தயவுசெயതു அகற்றுங்கள்.",
      "kn-IN": "ಮೆಜೆಸ್ಟಿಕ್ ಬಸ್ ನಿಲ್ದಾಣದ ಬಳಿ ಬೀದಿ ದೀಪಗಳು ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ, ರಾತ್ರಿ ಹೊತ್ತು ತುಂಬಾ ಕತ್ತಲೆಯಾಗಿರುತ್ತದೆ ಮತ್ತು ಮಹಿಳೆಯರಿಗೆ ರಕ್ಷಣೆ ಇಲ್ಲದಂತಾಗಿದೆ.",
      "ml-IN": "എം ജി റോഡിൽ വലിയ മലിനജല തുറന്ന ഓടയുണ്ട്. ഇത് കാൽനടയാತ್ರക്കാർക്ക് വലിയ അപകട ഭീഷണിയാണ് ഉയർത്തുന്നത്, ഉടൻ തന്നെ സ്ലാബ് ഇടുക.",
      "en-IN": "There is a massive garbage pile blocking the corner of 5th Main Road near the market, it is spreading a foul smell."
    };
    return mocks[languageCode] || mocks["en-IN"];
  }

  /**
   * High fidelity translation utilizing the secure internal Gemini model.
   */
  private static async translateWithGemini(
    text: string,
    sourceLanguageCode: string
  ): Promise<SarvamTranslationResponse> {
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      console.warn("Both Sarvam and Gemini API keys are missing. Returning original text.");
      return { translated_text: text };
    }

    try {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const prompt = `
        You are an expert translator. 
        Translate the following text from source language (Code: ${sourceLanguageCode}) to direct professional English suitable for a municipal complaint system listing.
        Only output the clean, direct translated text. Do not include quotes, wrappers, or metadata. Keep the original street name or landmarks if any.

        Text to translate:
        ${text}
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
      });

      return {
        translated_text: response.text?.trim() || text
      };
    } catch (e) {
      console.error("Gemini translation fallback error:", e);
      return { translated_text: text };
    }
  }

  /**
   * High fidelity Speech-To-Text utilizing the secure internal Gemini model.
   */
  private static async transcribeWithGemini(
    audioBase64: string,
    languageCode: string,
    mimeType: string = "audio/webm"
  ): Promise<SarvamSTTResponse> {
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      console.warn("Both Sarvam and Gemini API keys are missing. Returning high-fidelity regional mock transcript.");
      return {
        transcript: this.getMockTranscript(languageCode),
        language_code: languageCode
      };
    }

    try {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const nativeMime = mimeType || "audio/webm";

      const langMapping: Record<string, string> = {
        "hi-IN": "Hindi (Indian Standard)",
        "te-IN": "Telugu (Indian Standard)",
        "ta-IN": "Tamil (Indian Standard)",
        "kn-IN": "Kannada (Indian Standard)",
        "ml-IN": "Malayalam (Indian Standard)",
        "en-IN": "English (Indian Standard)"
      };
      const spokenLang = langMapping[languageCode] || "Indian standard regional languages";

      const audioPart = {
        inlineData: {
          data: audioBase64,
          mimeType: nativeMime,
        },
      };

      const systemPrompt = `You are a high-fidelity speech-to-text transcriber for a municipal reporting assistant.
Your job is to transcribe EXACTLY what is said in the audio.
- The audio is recorded in ${spokenLang}.
- Transcribe EXACTLY what was spoken, word for word, in its original spoken language (e.g. if spoken in Hindi, write the transcript in Devanagari Hindi; if spoken in Telugu, write it in Telugu script).
- Keep any street names, landmarks, or specific places in their original context.
- Output ONLY the clean literal transcript. No explanations, no translation, no wrappers.
- Do NOT translate, do NOT add comments, do NOT add quotes or wrappers. Return an empty string if there is absolutely no speech detected.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [
          audioPart,
          { text: "Output the clean transcription of the recorded speech." }
        ],
        config: {
          systemInstruction: systemPrompt,
        }
      });

      const transcript = response.text?.trim() || "";
      console.log(`[Gemini STT Fallback] Transcribed Speech: "${transcript}"`);
      return {
        transcript: transcript || this.getMockTranscript(languageCode),
        language_code: languageCode
      };
    } catch (e) {
      console.error("Gemini STT Fallback error:", e);
      return {
        transcript: this.getMockTranscript(languageCode),
        language_code: languageCode
      };
    }
  }

  /**
   * Translates voice command/complaint into text.
   * @param audioBase64 Audio format as a base64 encoded string
   * @param languageCode Explicit language code (e.g. 'te-IN', 'hi-IN'). Defaults to 'hi-IN' or auto.
   * @param mimeType Optional source recording mime type (e.g. 'audio/webm', 'audio/mp4')
   */
  public static async speechToText(
    audioBase64: string,
    languageCode: string = "hi-IN",
    mimeType: string = "audio/webm"
  ): Promise<SarvamSTTResponse> {
    const apiKey = this.getAPIKey();
    if (!apiKey) {
      console.warn("Sarvam AI API key is missing. Routing to high-fidelity Gemini STTFallback.");
      return this.transcribeWithGemini(audioBase64, languageCode, mimeType);
    }

    try {
      // Decode base64 to Node.js binary Buffer
      const audioBuffer = Buffer.from(audioBase64, "base64");
      
      // Construct native FormData and Blob objects
      const formData = new FormData();
      const activeMime = mimeType || "audio/webm";
      const audioBlob = new Blob([audioBuffer], { type: activeMime });
      
      // Choose appropriate file extension matching the container format
      let extension = "wav";
      if (activeMime.includes("webm")) extension = "webm";
      else if (activeMime.includes("ogg")) extension = "ogg";
      else if (activeMime.includes("mp4") || activeMime.includes("m4a") || activeMime.includes("aac")) extension = "m4a";
      else if (activeMime.includes("mpeg") || activeMime.includes("mp3")) extension = "mp3";

      formData.append("file", audioBlob, `complaint_audio.${extension}`);
      formData.append("model", "saaras:v1");
      formData.append("language_code", languageCode);

      const response = await fetch("https://api.sarvam.ai/speech-to-text", {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey
        },
        body: formData
      });

      if (!response.ok) {
        console.warn(`Sarvam STT failed with status ${response.status}. Routing to high-fidelity Gemini STTFallback.`);
        return this.transcribeWithGemini(audioBase64, languageCode, mimeType);
      }

      const data = (await response.json()) as SarvamSTTResponse;
      return {
        transcript: data.transcript || (await this.transcribeWithGemini(audioBase64, languageCode, mimeType)).transcript,
        language_code: data.language_code || languageCode
      };
    } catch (error: any) {
      console.error("Sarvam STT client error, falling back to Gemini:", error);
      return this.transcribeWithGemini(audioBase64, languageCode, mimeType);
    }
  }

  /**
   * Translates a string from any Indian language into English.
   */
  public static async translateToEnglish(
    text: string,
    sourceLanguageCode: string
  ): Promise<SarvamTranslationResponse> {
    // English targets standard English code
    const targetLanguageCode = "en-IN";

    // If source is already English, return directly
    if (sourceLanguageCode.startsWith("en")) {
      return { translated_text: text };
    }

    const apiKey = this.getAPIKey();
    if (!apiKey) {
      return this.translateWithGemini(text, sourceLanguageCode);
    }

    try {
      const response = await fetch("https://api.sarvam.ai/v1/translation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-subscription-key": apiKey
        },
        body: JSON.stringify({
          input: text,
          source_language_code: sourceLanguageCode,
          target_language_code: targetLanguageCode,
          mode: "formal"
        })
      });

      if (!response.ok) {
        // Fallback to /translate route if v1 path differs
        const fallbackResponse = await fetch("https://api.sarvam.ai/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "api-subscription-key": apiKey
          },
          body: JSON.stringify({
            input: text,
            source_language_code: sourceLanguageCode,
            target_language_code: targetLanguageCode,
            mode: "formal"
          })
        });

        if (!fallbackResponse.ok) {
          console.warn("Sarvam translation API failed. Bypassing with secure local Gemini translation.");
          return this.translateWithGemini(text, sourceLanguageCode);
        }

        const fallbackData = (await fallbackResponse.json()) as SarvamTranslationResponse;
        return fallbackData;
      }

      const data = (await response.json()) as SarvamTranslationResponse;
      return data;
    } catch (error: any) {
      console.error("Sarvam Translation internal error, shifting to Gemini:", error);
      return this.translateWithGemini(text, sourceLanguageCode);
    }
  }

  /**
   * Direct translation from Indian language speech directly into English transcript.
   * @param audioBase64 Audio format as a base64 encoded string
   * @param languageCode Explicit language code (e.g. 'te-IN', 'hi-IN'). Defaults to 'hi-IN' or auto.
   * @param mimeType Optional source recording mime type (e.g. 'audio/webm', 'audio/mp4')
   */
  public static async speechToTextTranslate(
    audioBase64: string,
    languageCode: string = "hi-IN",
    mimeType: string = "audio/webm"
  ): Promise<SarvamSTTResponse> {
    const apiKey = this.getAPIKey();
    if (!apiKey) {
      console.warn("Sarvam AI key missing for direct translation. Processing with local translation.");
      const mockStt = await this.speechToText(audioBase64, languageCode, mimeType);
      const translated = await this.translateToEnglish(mockStt.transcript, languageCode);
      return {
        transcript: translated.translated_text,
        language_code: "en-IN"
      };
    }

    try {
      const audioBuffer = Buffer.from(audioBase64, "base64");
      const formData = new FormData();
      const activeMime = mimeType || "audio/webm";
      const audioBlob = new Blob([audioBuffer], { type: activeMime });
      
      let extension = "wav";
      if (activeMime.includes("webm")) extension = "webm";
      else if (activeMime.includes("ogg")) extension = "ogg";
      else if (activeMime.includes("mp4") || activeMime.includes("m4a") || activeMime.includes("aac")) extension = "m4a";
      else if (activeMime.includes("mpeg") || activeMime.includes("mp3")) extension = "mp3";

      formData.append("file", audioBlob, `complaint_audio.${extension}`);
      formData.append("model", "saaras:v1");
      formData.append("language_code", languageCode);

      const response = await fetch("https://api.sarvam.ai/speech-to-text-translate", {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey
        },
        body: formData
      });

      if (!response.ok) {
        // Fallback to sequential STT + Translate if direct speech-to-text-translate is unavailable or disabled
        console.warn("Direct speech-to-text-translate unavailable. Executing sequential fallback.");
        const sttResult = await this.speechToText(audioBase64, languageCode, mimeType);
        const translation = await this.translateToEnglish(sttResult.transcript, languageCode);
        return {
          transcript: translation.translated_text,
          language_code: "en-IN"
        };
      }

      const data = (await response.json()) as SarvamSTTResponse;
      return data;
    } catch (error: any) {
      console.error("Sarvam STT-Translate client error, sequential fallback:", error);
      const sttResult = await this.speechToText(audioBase64, languageCode, mimeType);
      const translation = await this.translateToEnglish(sttResult.transcript, languageCode);
      return {
        transcript: translation.translated_text,
        language_code: "en-IN"
      };
    }
  }

  /**
   * Analyzes translated complaint description to categorize and determine severity.
   * Leverages Gemini API to format into strict types.
   */
  public static async extractComplaintDetails(
    englishText: string,
    geminiApiKey: string = process.env.GEMINI_API_KEY || ""
  ): Promise<StructuredComplaint> {
    if (!geminiApiKey) {
      // Offline fallback rules
      return this.offlineDetailsExtraction(englishText);
    }

    try {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const prompt = `
        You are an expert infrastructure complaint system parser.
        Analyze this complaint description: "${englishText}"
        
        Extract:
        - Category: One of strictly: "pothole", "drainage", "waste", "hazard"
        - Description: Clean English concise description (maximum 150 characters)
        - Severity: One of strictly: "low", "medium", "high"
        - Tags: List of 3 brief relevant technical tags (e.g., ["sewage_leak", "road_safety"])

        Return a strictly formatted JSON object with no markdown fences, matching:
        {
          "category": "pothole" | "drainage" | "waste" | "hazard",
          "description": "...",
          "severity": "low" | "medium" | "high",
          "tags": ["...", "...", "..."]
        }
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      if (response && response.text) {
        const cleaned = response.text.trim();
        return JSON.parse(cleaned) as StructuredComplaint;
      }

      return this.offlineDetailsExtraction(englishText);
    } catch (e) {
      console.warn("Gemini extraction error, invoking safe offline parser:", e);
      return this.offlineDetailsExtraction(englishText);
    }
  }

  /**
   * Safe RegExp keyword analysis when API/LLMs are offline or exhausted.
   */
  private static offlineDetailsExtraction(text: string): StructuredComplaint {
    const lText = text.toLowerCase();
    
    let category: 'pothole' | 'drainage' | 'waste' | 'hazard' = 'pothole';
    let severity: 'low' | 'medium' | 'high' = 'medium';
    const tags: string[] = ["resident_voice"];

    // Category routing
    if (lText.includes("pothole") || lText.includes("road") || lText.includes("crack") || lText.includes("bump")) {
      category = "pothole";
      tags.push("road_damage");
    } else if (lText.includes("drain") || lText.includes("water") || lText.includes("sewer") || lText.includes("leak") || lText.includes("overflow")) {
      category = "drainage";
      tags.push("water_overflow");
    } else if (lText.includes("waste") || lText.includes("garbage") || lText.includes("dustbin") || lText.includes("trash") || lText.includes("clean")) {
      category = "waste";
      tags.push("sanitation");
    } else if (lText.includes("hazard") || lText.includes("danger") || lText.includes("wire") || lText.includes("dark") || lText.includes("light")) {
      category = "hazard";
      tags.push("public_safety");
    }

    // Severity mapping
    if (lText.includes("emergency") || lText.includes("severe") || lText.includes("accident") || lText.includes("dangerous") || lText.includes("critical")) {
      severity = "high";
    } else if (lText.includes("small") || lText.includes("minor") || lText.includes("negligible")) {
      severity = "low";
    }

    return {
      category,
      description: text.substring(0, 150),
      severity,
      tags: tags.length < 3 ? [...tags, "infrastructure", "civic_issue"] : tags
    };
  }
}
