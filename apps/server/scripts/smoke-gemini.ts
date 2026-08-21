import { createGeminiProvider } from "../src/providers/gemini.js";

if (!process.env.GEMINI_API_KEY) {
  console.log("Skipping smoke: no GEMINI_API_KEY");
  process.exit(0);
}

const provider = createGeminiProvider();
const result = await provider.complete({
  sessionGoal: "Smoke test goal",
  agentName: "Tester",
  agentRole: "QA Engineer",
  agentFocus: "verify API wiring",
  topic: "brainstorm",
  agents: [
    {
      id: "smoke-agent",
      name: "Tester",
      role: "QA Engineer",
      focus: "verify API wiring",
    },
  ],
  recentMessages: [],
});

console.log("text:", result.text.slice(0, 120));
console.log("usage:", result.usage);
