import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { listAllTools } from "./tools.js";

interface Page {
  names: string[];
  nextCursor?: string;
}

/** Connects a client to an in-memory MCP server that serves tools/list from `pages`, keyed by cursor */
async function setup(pages: Record<string, Page>) {
  const cursors: (string | undefined)[] = [];
  const server = new Server({ name: "remote", version: "1.0.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async ({ params }) => {
    cursors.push(params?.cursor);
    const page = pages[params?.cursor ?? "first"];
    return {
      tools: page.names.map((name) => ({ name, inputSchema: { type: "object" as const } })),
      ...(page.nextCursor !== undefined && { nextCursor: page.nextCursor }),
    };
  });

  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, cursors };
}

test("listAllTools follows nextCursor until the last page", async () => {
  const { client, cursors } = await setup({
    first: { names: ["a", "b"], nextCursor: "p2" },
    p2: { names: ["c"], nextCursor: "p3" },
    p3: { names: ["d"] },
  });

  const tools = await listAllTools(client);
  assert.deepEqual(tools.map((t) => t.name), ["a", "b", "c", "d"]);
  assert.deepEqual(cursors, [undefined, "p2", "p3"]);
});

test("listAllTools makes one request when there is a single page", async () => {
  const { client, cursors } = await setup({ first: { names: ["a"] } });

  assert.deepEqual((await listAllTools(client)).map((t) => t.name), ["a"]);
  assert.deepEqual(cursors, [undefined]);
});

test("listAllTools stops when the server repeats a cursor", async () => {
  const { client, cursors } = await setup({
    first: { names: ["a"], nextCursor: "p2" },
    p2: { names: ["b"], nextCursor: "p2" },
  });

  assert.deepEqual((await listAllTools(client)).map((t) => t.name), ["a", "b"]);
  assert.deepEqual(cursors, [undefined, "p2"]);
});
