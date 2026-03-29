import type { ServiceName, ToolCall, Model } from "./LLM.types";
import APIv1 from "./APIv1";

/**
 * @category LLMs
 */
export default class Moonshot extends APIv1 {

    static override readonly service: ServiceName = "moonshot";

    static override DEFAULT_BASE_URL: string = "https://api.moonshot.ai/v1";

    static override DEFAULT_MODEL = "kimi-k2.5";

    static override isLocal: boolean = false;

    static override isBearerAuth = true;

    override parseToolsChunk(data: any): ToolCall[] {
        const getPendingToolCall = (index: number) => {
            // create / extends the array in cache
            if (!this.cache['pending_tool_calls']) {
                this.cache['pending_tool_calls'] = [{ id: "", name: "", input: "" }];
            } else if (index === this.cache['pending_tool_calls'].length) {
                this.cache['pending_tool_calls'].push({ id: "", name: "", input: "" });
            }
            return this.cache['pending_tool_calls'][index];
        };


        if (data.choices && Array.isArray(data.choices)) {

            for (const choice of data.choices) {
                if (choice.delta && choice.delta.tool_calls) {
                    for (const toolCall of choice.delta.tool_calls) {
                        let index = toolCall.index || 0;
                        let pendingToolCall = getPendingToolCall(index)
                        if (toolCall.id) {
                            pendingToolCall.id = toolCall.id;
                        }
                        if (toolCall.function && toolCall.function.name) {
                            pendingToolCall.name = toolCall.function.name;
                        }

                        if (toolCall.function && toolCall.function.arguments) {
                            pendingToolCall.input += toolCall.function.arguments; // concatenate arguments if they come in multiple chunks
                        }
                    }
                }
            }

            if (data.choices.some((choice: any) => choice.finish_reason === "tool_calls")) {
                const completeToolCalls = this.cache['pending_tool_calls'] || [];
                this.cache['pending_tool_calls'] = null; // reset cache

                // transform string arguments into JSON objects
                return completeToolCalls.map((toolCall: any) => ({
                    id: toolCall.id,
                    name: toolCall.name,
                    input: JSON.parse(toolCall.input)
                } as ToolCall));
            }
        }
        return [];
    }

    override async getModels(): Promise<Model[]> {
        const response = await fetch(`${this.baseUrl}/models`, {
            headers: {
                Authorization: `Bearer ${this.apiKey}`
            }
        });
        if (response.ok) {
            return ((await response.json() as any).data as any[]).map((item: any) => ({
                service: item.owned_by || Moonshot.service,
                name: item.id,
                created: new Date(item.created * 1000),
                max_input_tokens: item.context_length || 0,
                raw: item
            } as Model));
        } else {
            throw new Error(`Failed to fetch models: ${response.status} ${response.statusText}`);
        }
    }
}
