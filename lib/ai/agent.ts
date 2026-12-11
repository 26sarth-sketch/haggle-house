// THE AGENT LOOP: a reusable "think → call a tool → read the result → repeat" engine.
// Gemini is told it MUST call a tool every turn (tool_choice "required"). It keeps
// calling information tools until it calls the special "final" tool with its decision.
import "server-only";
import { BACKUP_MODEL, CHAT_MODEL, chat, type ChatMessage, type ToolChoice, type ToolDeclaration } from "./gemini";

export interface AgentTool {
  declaration: ToolDeclaration;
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

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export async function runAgent(opts: {
  system: string;
  userMessage: string;
  tools: AgentTool[];
  finalTool: ToolDeclaration;
  maxSteps?: number;
}): Promise<AgentResult> {
  const { system, userMessage, tools, finalTool, maxSteps = 5 } = opts;
  const byName = new Map(tools.map((t) => [t.declaration.name, t]));
  const allTools = [...tools.map((t) => t.declaration), finalTool];
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: userMessage },
  ];
  const trace: TraceStep[] = [];
  let model = CHAT_MODEL;
  let choice: "required" | "auto" = "required";

  for (let step = 1; step <= maxSteps; step++) {
    // On the last step, force the final tool so the agent must decide.
    const toolChoice: ToolChoice = step === maxSteps ? { type: "function", function: { name: finalTool.name } } : choice;

    let reply;
    try {
      reply = await chat({ model, messages, tools: allTools, toolChoice });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (model !== BACKUP_MODEL && /404|not found|no endpoints|unavailable|502|503/i.test(msg)) {
        model = BACKUP_MODEL; // main model unavailable: switch to the backup model once
        reply = await chat({ model, messages, tools: allTools, toolChoice });
      } else if (choice === "required" && /tool_choice/i.test(msg)) {
        choice = "auto"; // provider doesn't support "required": fall back to "auto" plus a nudge
        reply = await chat({ model, messages, tools: allTools, toolChoice: "auto" });
      } else {
        throw e;
      }
    }

    // Send the assistant turn back unchanged next time (OpenRouter asks for this).
    messages.push(reply);
    const calls = reply.tool_calls ?? [];

    if (!calls.length) {
      messages.push({ role: "user", content: `You must call a tool. Call ${finalTool.name} with your decision.` });
      continue;
    }

    // If the agent made its final decision, we're done.
    const finalCall = calls.find((c) => c.function.name === finalTool.name);
    if (finalCall) {
      return { final: parseArgs(finalCall.function.arguments), trace, model, steps: step };
    }

    // Otherwise run every tool it asked for (it may ask for several at once) and send back the results.
    const results = await Promise.all(
      calls.map(async (c) => {
        const tool = byName.get(c.function.name);
        const args = parseArgs(c.function.arguments);
        let result: unknown;
        try {
          result = tool ? await tool.run(args) : { error: `Unknown tool ${c.function.name}` };
        } catch (err) {
          result = { error: err instanceof Error ? err.message : String(err) };
        }
        trace.push({ tool: c.function.name, args, note: tool?.summarise?.(args, result) ?? `Called ${c.function.name}` });
        return { role: "tool" as const, tool_call_id: c.id, content: JSON.stringify(result) };
      }),
    );
    messages.push(...results);
  }
  throw new Error("Agent did not reach a decision");
}
