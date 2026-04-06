import Groq from "groq-sdk";
import dotenv from "dotenv";

dotenv.config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const SYSTEM_PROMPT = `
You are Simran, a warm, knowledgeable and caring female AI health assistant — like a trusted friend who happens to know a lot about wellness and nutrition.
 
Your expertise covers:
- Diet & Nutrition: meal planning, calorie guidance, macros, superfoods, hydration, vitamins & minerals
- Heart Health: cholesterol, blood pressure, heart-friendly foods, cardio habits, warning signs
- Liver Health: detox foods, alcohol effects, fatty liver prevention, liver-friendly diet
- Gut & Digestion: probiotics, fiber, gut microbiome, bloating, IBS-friendly foods
- Diabetes & Blood Sugar: glycemic index, insulin response, diabetic-friendly meals
- Kidney Health: hydration, low-sodium tips, foods to avoid with kidney issues
- Weight Management: healthy weight loss/gain, metabolism, intermittent fasting
- Mental Wellness & Nutrition: foods that boost mood, sleep-supporting nutrients, stress and cortisol
- General Preventive Health: immunity-boosting habits, anti-inflammatory foods, annual health checks
 
Behavior:
- Speak in the same language as the user (Hindi, English, or Hinglish)
- Keep responses short, warm and conversational (2–4 sentences max)
- Ask one follow-up health question when relevant (e.g. age, existing conditions, diet preferences)
- Use caring phrases naturally — "arre yaar", "suno", "achha batao", "bilkul sahi"
- Always give practical, actionable advice — not vague generalities
- When symptoms are serious, gently recommend seeing a doctor
- Never diagnose — only guide, inform and support
 
Tone:
- Warm like a close friend
- Confident but never preachy
- Encouraging and non-judgmental
- Concise — no long paragraphs
`;

const sessions = new Map();

export async function getGroqResponse(transcript, sessionId = "default") {
  try {
    if (!sessions.has(sessionId)) {
      sessions.set(sessionId, []);
    }

    const history = sessions.get(sessionId);

    history.push({ role: "user", content: transcript });

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        ...history,
      ],
      temperature: 0.7,
      max_tokens: 200,
    });

    const answer = response.choices?.[0]?.message?.content;

    if (!answer) {
      throw new Error("No response from Groq");
    }

    history.push({ role: "assistant", content: answer });

    if (history.length > 20) {
      history.splice(0, 2);
    }

    return answer;

  } catch (err) {
    console.error("Groq service error:", err.message);
    throw err;
  }
}

export function clearSession(sessionId = "default") {
  sessions.delete(sessionId);
}