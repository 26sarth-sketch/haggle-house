// THE AGENT LOOP: a reusable "think → call a tool → read the result → repeat" engine.
// Gemini is told it MUST call a function every turn (mode ANY). It keeps calling
// information tools until it calls the special "final" tool with its decision.
import "server-only";
import { FunctionCallingConfigMode, ThinkingLevel, type Content, type FunctionDeclaration } from "@google/genai";
import { BACKUP_MODEL, CHAT_MODEL, getClient } from "./gemini";

export interface AgentTool {
  declaration: FunctionDeclaration;
  run: (args: Record<string, unknown>) => Promise<unknown> | unknown;
  summarise?: (args: Record<string, unknown>, result: unknown) => string; // plain-English line for the "AI thinking" panel
}

export interface TraceStep {
  tool: string;
  args: Record<string, unknown>;
  note: string;
}

export interface AgentResult {
  final: Record<string, unknown>;
  trace: TraceStep[];
  model: string;
  steps: number;
}

export async function runAgent(opts: {
  system: string;
  userMessage: string;
  tools: AgentTool[];
  finalTool: FunctionDeclaration;
  maxSteps?: number;
}): Promise<AgentResult> {
  const { system, userMessage, tools, finalTool, maxSteps = 5 } = opts;
  const byName = new Map(tools.map((t) => [t.declaration.name!, t]));
  const contents: Content[] = [{ role: "user", parts: [{ text: userMessage }] }];
  const trace: TraceStep[] = [];
  let model = CHAT_MODEL;

  for (let step = 1; step <= maxSteps; step++) {
    // On the last step, only the final tool is allowed, so the agent must decide.
    const lastStep = step === maxSteps;
    const declarations = lastStep ? [finalTool] : [...tools.map((t) => t.declaration), finalTool];

    const call = (m: string) =>
      getClient().models.generateContent({
        model: m,
        contents,
        config: {
          systemInstruction: system,
          tools: [{ functionDeclarations: declarations }],
          toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } },
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL }, // fastest responses
          temperature: 0.8,
        },
      });

    let response;
    try {
      response = await call(model);
    } catch (e) {
      // If the main model isn't available for this key, switch to the backup model once.
      const msg = e instanceof Error ? e.message : String(e);
      if (model !== BACKUP_MODEL && /404|NOT_FOUND|not found|not supported/i.test(msg)) {
        model = BACKUP_MODEL;
        response = await call(model);
      } else {
        throw e;
      }
    }

    const calls = response.functionCalls ?? [];
    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) contents.push(modelContent);

    if (!calls.length) {
      contents.push({ role: "user", parts: [{ text: `You must call a function. Call ${finalTool.name} with your decision.` }] });
      continue;
    }

    // If the agent made its final decision, we're done.
    const finalCall = calls.find((c) => c.name === finalTool.name);
    if (finalCall) {
      return { final: finalCall.args ?? {}, trace, model, steps: step };
    }

    // Otherwise run every tool it asked for (it may ask for several at once) and send back the results.
    const results = await Promise.all(
      calls.map(async (c) => {
        const tool = byName.get(c.name ?? "");
        const args = c.args ?? {};
        let result: unknown;
        try {
          result = tool ? await tool.run(args) : { error: `Unknown tool ${c.name}` };
        } catch (err) {
          result = { error: err instanceof Error ? err.message : String(err) };
        }
        trace.push({ tool: c.name ?? "?", args, note: tool?.summarise?.(args, result) ?? `Called ${c.name}` });
        return { functionResponse: { id: c.id, name: c.name, response: { result } } };
      }),
    );
    contents.push({ role: "user", parts: results });
  }
  throw new Error("Agent did not reach a decision");
}
