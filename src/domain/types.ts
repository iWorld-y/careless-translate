export interface ExtensionSettings {
  enabled: boolean;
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
}

export interface ParagraphReplacement {
  paragraphId: string;
  replacements: ReplacementItem[];
}
