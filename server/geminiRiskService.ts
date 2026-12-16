import { GoogleGenAI } from '@google/genai';
import type {
  AiRiskExplanation,
  ExposureSnapshot,
  RiskCategory,
  Timeframe,
} from '../src/types/exposure.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateGroundedRiskExplanation(params: {
  snapshot: ExposureSnapshot;
  category: RiskCategory;
  focusAsset?: string;
  focusTrader?: string;
  findingId?: string;
}): Promise<AiRiskExplanation> {
  const { snapshot, category, focusAsset, focusTrader, findingId } = params;
  const ai = getGeminiClient();

  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured in server secrets. Configure GEMINI_API_KEY in Settings > Secrets to generate AI-grounded risk interpretations.',
    );
  }

  // Construct strictly grounded structured evidence context from snapshot
  const matchingFinding = snapshot.riskFindings.find(
    (f) => (findingId ? f.id === findingId : f.category === category),
  );

  const relevantCrowding = focusAsset
    ? snapshot.crowding.filter((c) => c.assetSymbol === focusAsset.toUpperCase())
    : snapshot.crowding.slice(0, 5);

  const relevantClusters = snapshot.graph.sharedClusters.slice(0, 4);
  const recentEvents = snapshot.events.slice(0, 8).map((e) => ({
    actionType: e.actionType,
    trader: e.traderHandle,
    asset: e.assetSymbol,
    direction: e.direction,
    timestamp: e.timestamp,
    summary: e.summary,
  }));

  const groundedPayload = {
    dataMode: snapshot.apiStatus.mode,
    timeframe: snapshot.timeframe,
    requestedCategory: category,
    focusAsset: focusAsset ?? null,
    focusTrader: focusTrader ?? null,
    baselineFinding: matchingFinding ?? null,
    crowdingMetrics: relevantCrowding.map((c) => ({
      asset: c.assetSymbol,
      sector: c.sectorName,
      score: c.score,
      category: c.category,
      crowdDirection: c.crowdDirection,
      longTraders: c.longTraders,
      shortTraders: c.shortTraders,
      contributingTraders: c.contributingTraders.map((t) => `${t.handle} (${t.direction})`),
      unavailableComponents: c.unavailableComponents,
    })),
    sharedFactorClusters: relevantClusters,
    recentLifecycleEvents: recentEvents,
    dataLimitations: snapshot.dataLimitations,
  };

  const systemInstruction = [
    'You are an institutional market risk intelligence analyst for the EXPOSURE platform.',
    'STRICT GROUNDING RULES:',
    '1. Only cite traders, assets, scores, counts, and events present in the provided JSON payload.',
    '2. NEVER invent trades, entry prices, PnL figures, timestamps, or external sources.',
    '3. If dataMode is "demo", explicitly note in limitations that the analysis interprets demonstration dataset records.',
    '4. If a metric is missing or marked unavailable, state the limitation transparently.',
    '5. Communicate clearly why seemingly diversified positions may share the same underlying market factor.',
  ].join('\n');

  const model = 'gemini-4-hydrogen';

  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: `Analyze the following structured positioning telemetry for category "${category}" over timeframe "${snapshot.timeframe}" and produce a grounded institutional risk intelligence report.\n\nTELEMETRY JSON:\n${JSON.stringify(groundedPayload, null, 2)}`,
    store: false,
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          finding: {
            type: 'string',
            description: 'Clear, 2-4 sentence institutional explanation of the hidden risk or crowding pattern.',
          },
          supportingData: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                metric: { type: 'string' },
                value: { type: 'string' },
                provenance: { type: 'string' },
              },
              required: ['metric', 'value', 'provenance'],
            },
          },
          relevantTraders: {
            type: 'array',
            items: { type: 'string' },
          },
          relevantAssets: {
            type: 'array',
            items: { type: 'string' },
          },
          confidenceLevel: {
            type: 'string',
            enum: ['High', 'Moderate', 'Exploratory'],
          },
          limitations: {
            type: 'string',
          },
        },
        required: [
          'finding',
          'supportingData',
          'relevantTraders',
          'relevantAssets',
          'confidenceLevel',
          'limitations',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response while generating risk intelligence.');
  }

  const parsed = JSON.parse(rawText) as {
    finding: string;
    supportingData: Array<{ metric: string; value: string; provenance: string }>;
    relevantTraders: string[];
    relevantAssets: string[];
    confidenceLevel: 'High' | 'Moderate' | 'Exploratory';
    limitations: string;
  };

  return {
    findingId,
    category,
    finding: parsed.finding,
    supportingData: parsed.supportingData,
    relevantTraders: parsed.relevantTraders,
    relevantAssets: parsed.relevantAssets,
    timeframe: snapshot.timeframe as Timeframe,
    confidenceLevel: parsed.confidenceLevel,
    limitations: parsed.limitations,
    generatedAt: new Date().toISOString(),
    modelUsed: model,
    provenance: 'ai_explanation',
  };
}
