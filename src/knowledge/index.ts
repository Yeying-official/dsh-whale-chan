/**
 * Public surface of the local knowledge-base channel.
 *
 * `McpHttpClient` speaks MCP over HTTP; `McpKnowledgeReader` owns which servers
 * to call and how to merge them; `KnowledgeService` is the runtime/HTTP gateway;
 * `KnowledgeAwareResearch` joins the local answer with web research at the
 * brain's `ResearchPort` seam.
 */
export * from './types.ts'
export * from './mcp-client.ts'
export * from './normalize.ts'
export * from './reader.ts'
export * from './service.ts'
export * from './research.ts'
