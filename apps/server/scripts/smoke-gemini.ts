import { config as loadEnv } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { createGeminiProvider } from "../src/providers/gemini.js";

const here = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(here, "../../../.env") });
loadEnv({ path: resolve(here, "../.env"), override: true });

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
  resultFormat: "default",
  turnCount: 0,
  agentCount: 1,
  currentResult: "",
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
