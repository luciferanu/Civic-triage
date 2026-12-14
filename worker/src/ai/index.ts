import { config } from "../config.js";
import { bedrockProvider } from "./bedrock.js";
import { geminiProvider } from "./gemini.js";
import { mockProvider } from "./mock.js";
import type { AiProvider } from "./types.js";

export const ai: AiProvider = { mock: mockProvider, gemini: geminiProvider, bedrock: bedrockProvider }[config.provider];
