export type DifficultyLevel = "basic" | "intermediate" | "advanced" | "professional";

export type DensityLevel = "low" | "medium" | "high";

export interface ExtensionSettings {
  enabled: boolean;
  difficulty: DifficultyLevel;
  density: DensityLevel;
  apiKey: string;
  apiEndpoint: string;
  model: string;
  domainBlacklist: string[];
  debug: boolean;
}

export interface ParagraphInput {
  paragraphId: string;
  text: string;
}

export interface ReplacementItem {
  source: string;
  target: string;
  level?: DifficultyLevel;
}

export interface ParagraphReplacement {
  paragraphId: string;
  replacements: ReplacementItem[];
}
