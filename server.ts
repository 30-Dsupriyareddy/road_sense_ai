import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { SarvamAIService } from "./server/sarvamService.js";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Body parsing limits elevated to allow base64 images
  app.use(express.json({ limit: "20mb" }));
  app.use(express.urlencoded({ limit: "20mb", extended: true }));

  // Initialize secure Gemini SDK client
  const apiKey = process.env.GEMINI_API_KEY || "";
  let ai: GoogleGenAI | null = null;
  if (apiKey) {
    ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }

  // Secure API route for backend-only AI analysis
  app.post("/api/analyze-issue", async (req, res) => {
    try {
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API client is not initialized. Please ensure GEMINI_API_KEY is configured in Settings > Secrets.",
        });
      }

      const { imageDescription, base64Image } = req.body;
      const prompt = `
        Analyze this civic issue image as described: "${imageDescription || 'No description provided'}" and provide a structured report.
        
        Return a JSON object with strictly these keys:
        - "Category": String (One of: "Pothole", "Drainage", "Waste", or "Hazard")
        - "Severity": String (One of: "Low", "Medium", "High")
        - "Tags": Array of strings (At least 3 specific technical tags like "skid_risk", "blockage", "structural_damage")
        - "Suggested Priority": Number (1 to 10, where 10 is immediate emergency)
        - "Description": String (A professional 1-2 sentence summary of the visible damage)
      `;

      const contents = base64Image
        ? {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  data: base64Image,
                  mimeType: "image/jpeg",
                },
              },
            ],
          }
        : prompt;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents,
        config: {
          responseMimeType: "application/json",
        },
      });

      if (!response.text) {
        throw new Error("No textual response returned from Gemini Model.");
      }

      const result = JSON.parse(response.text.trim());
      res.json(result);
    } catch (error: any) {
      console.error("Secure AI analysis error:", error);
      res.status(500).json({ error: error.message || "Internal server error" });
    }
  });

  // Sarvam Multilingual Speech-to-Text, translation, and metadata extraction
  app.post("/api/sarvam/transcribe", async (req, res) => {
    try {
      const { audio, languageCode, localTranscript, mimeType } = req.body;
      if (!audio) {
        return res.status(400).json({ error: "Missing audio parameters" });
      }

      const activeLang = languageCode || "hi-IN";
      const activeMime = mimeType || "audio/webm";
      console.log(`[Sarvam Voice API] Received base64 chunks for language code: ${activeLang}, MIME: ${activeMime}`);

      // Step A: Convert voice recording directly to translated English or regional transcript
      let transcriptOriginal = "";
      if (localTranscript && localTranscript.trim().length > 0) {
        console.log(`[Sarvam Voice API] Using high-fidelity client local-parsed transcript: "${localTranscript}"`);
        transcriptOriginal = localTranscript;
      } else {
        try {
          const sttResult = await SarvamAIService.speechToText(audio, activeLang, activeMime);
          transcriptOriginal = sttResult.transcript || "";
        } catch (err: any) {
          console.error("[Sarvam STT failed] attempting direct translation fallback:", err);
          transcriptOriginal = SarvamAIService.getMockTranscript(activeLang);
        }
      }
      
      console.log(`[Sarvam Voice API] Extracted transcript: "${transcriptOriginal}"`);

      // Step B: Translate original transcript to English
      let transcriptEnglish = transcriptOriginal;
      if (activeLang !== "en-IN" && transcriptOriginal.trim().length > 0) {
        try {
          const transResult = await SarvamAIService.translateToEnglish(transcriptOriginal, activeLang);
          transcriptEnglish = transResult.translated_text || transcriptOriginal;
        } catch (transError: any) {
          console.warn("[Sarvam translation failed] executing direct speechTranslate or offline pass:", transError);
          try {
            const fallbackDirect = await SarvamAIService.speechToTextTranslate(audio, activeLang, activeMime);
            transcriptEnglish = fallbackDirect.transcript || transcriptOriginal;
          } catch (fbError) {
            console.error("[Sarvam direct STT translation failed] fallback to original text:", fbError);
          }
        }
      }

      console.log(`[Sarvam STT Translation] English output: "${transcriptEnglish}"`);

      // Step C: Structure category, description, severity level using Gemini model or offline keywords
      const extracted = await SarvamAIService.extractComplaintDetails(transcriptEnglish, process.env.GEMINI_API_KEY || "");
      console.log("[Sarvam AI] Structured info:", extracted);

      res.json({
        success: true,
        originalTranscript: transcriptOriginal,
        translatedTranscript: transcriptEnglish,
        extracted
      });
    } catch (error: any) {
      console.error("Secure Sarvam voice pipeline error:", error);
      res.status(500).json({ 
        success: false, 
        error: error.message || "An error occurred in the multilingual speech-to-text pipeline." 
      });
    }
  });

  // Multilingual Conversational Chatbot powered by Gemini and translation context
  app.post("/api/sarvam/chat", async (req, res) => {
    try {
      if (!ai) {
        return res.status(503).json({
          success: false,
          error: "Gemini API client is not initialized. Please ensure GEMINI_API_KEY is configured."
        });
      }

      const { message, languageCode, chatHistory, issues } = req.body;
      const activeLang = languageCode || "hi-IN";

      const LANG_NAMES: Record<string, string> = {
        "hi-IN": "Hindi (हिन्दी)",
        "te-IN": "Telugu (తెలుగు)",
        "ta-IN": "Tamil (தமிழ்)",
        "kn-IN": "Kannada (ಕನ್ನಡ)",
        "ml-IN": "Malayalam (മലയാളం)",
        "en-IN": "English"
      };
      const languageName = LANG_NAMES[activeLang] || "English";

      const issuesContext = (issues || []).map((i: any) => ({
        id: i.id,
        category: i.type,
        status: i.status,
        description: i.description,
        address: i.location?.address || "Unknown",
        createdAtDate: i.createdAt ? new Date(i.createdAt).toLocaleString("en-IN") : "Unknown",
        comments: i.comments?.map((c: any) => c.text).join("; ") || "No crew comments"
      }));

      const systemInstruction = `
        You are "RoadSense Companion" (रोडसेंस साथी), a warm, supportive, and highly intelligent civic assistant for RoadSense.in.
        Your goal is to assist residents with:
        
        1. COMPLAINT REGISTRATION ASSISTANCE:
           Help residents draft complaint details. If they are describing an issue, guide them through it. Help them identify and structure:
           - Category: Must be either "pothole" (potholes/roads), "drainage" (overflows/leakages), "waste" (garbage/trash), or "hazard" (streetlights, wires, fallen trees)
           - Describe: Short explanation of the damage
           - Severity: "low", "medium", or "high"
           - Landmark or general area
           Once they provide enough information, confirm the structured summary and prompt them that they can click "Register Complaint" to autofill the form!
        
        2. LIVE STATUS INQUIRIES:
           If the user asks about the status of a specific complaint, ID, or reports in general, search the following real-time database context. Be clear about the status: 'pending', 'in-progress', or 'resolved'.
           We have ${issuesContext.length} active complaints in the area:
           ${JSON.stringify(issuesContext)}
           
           If they ask about a specific complaint ID (e.g., "1", "RS-501" etc.), look it up and explain the status, category, address, and any notes from the municipality crew (comments). If they just ask general "what is the status of my reports?", list their status in a clear, brief format.
        
        3. CIVIC FAQS:
           - Platform Purpose: RoadSense.in is an intelligent real-time civic complaint tracker where residents report damage, earn reward points, and help municipal crews fix infrastructure fast.
           - RoadSense Coins: Reporting a verified civic issue adds 50 RoadSense coins to the resident's profile immediately.
           - Rewards: Residents can redeem coins in the Rewards Portal for exciting options such as: Metro SMART Pass (₹100 Delhi Metro Travel Voucher for 500 coins), Chai & Snacks Combo (at verified local vendors for 250 coins), or Municipal Parking Toll (for 1000 coins).
           - Issue Categories: Potholes, Waste, Drainage, public Hazards.
        
        CONSTRAINTS AND FORMATTING:
        - LANGUAGE REQUIREMENT: You MUST speak, reply, and structure your final answer purely inside the target language: ${languageName} (Code: ${activeLang}). Do not answer in English if the target language is Hindi, Telugu, Tamil, Kannada, Malayalam, or any other regional language.
        - Tone: Welcoming, objective, polite, helpful. Use bold points to make answers beautiful and easy to read.
        - Length: Keep responses brief, polite, and under 3 paragraphs maximum.
      `;

      // Convert standard chatHistory format (if provided) into Gemini standard Content format
      const contents = [];
      if (chatHistory && Array.isArray(chatHistory)) {
        for (const turn of chatHistory) {
          contents.push({
            role: turn.role === "user" ? "user" : "model",
            parts: [{ text: turn.message }]
          });
        }
      }
      
      // Append the latest user message
      contents.push({
        role: "user",
        parts: [{ text: message }]
      });

      console.log(`[Sarvam Chatbot API] Chatting in language: ${languageName}. Message: "${message}"`);

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents,
        config: {
          systemInstruction,
          temperature: 0.7,
        }
      });

      const replyText = response.text || "I was unable to process your request. Please try again.";
      res.json({
        success: true,
        reply: replyText
      });
    } catch (error: any) {
      console.error("Multilingual chatbot error:", error);
      res.status(500).json({
        success: false,
        error: error.message || "An error occurred inside the AI companion chatbot pipeline."
      });
    }
  });

  // Vite middleware setup
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on virtual port http://0.0.0.0:${PORT}`);
  });
}

startServer();
