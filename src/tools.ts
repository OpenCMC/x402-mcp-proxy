import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";

/** Lists every tool a remote offers. tools/list is paginated, so follow nextCursor to the last page. */
export async function listAllTools(client: Client): Promise<Tool[]> {
  const all: Tool[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;

  while (true) {
    const { tools, nextCursor } = await client.listTools(cursor === undefined ? undefined : { cursor });
    all.push(...tools);
    // A repeated cursor would loop forever, so treat it as the end of the list
    if (nextCursor === undefined || seen.has(nextCursor)) return all;
    seen.add(nextCursor);
    cursor = nextCursor;
  }
}
