import assert from "node:assert/strict"
import { mock, test } from "node:test"
import { anthropicGateway, anthropicInput } from "../lib/anthropic.ts"


test("native Claude conversion preserves images, tool identities, and tool results", () => {
  const input = anthropicInput({ messages: [
    { role: "system", content: "Board context" },
    { role: "user", content: [{ type: "text", text: "Read this board" }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }] },
    { role: "assistant", content: null, tool_calls: [{ id: "call1", function: { name: "get_note", arguments: '{"id":"note1"}' } }] },
    { role: "tool", tool_call_id: "call1", content: "Original evidence" },
  ] })
  assert.equal(input.system, "Board context")
  assert.deepEqual(input.messages[1].content, [{ type: "tool_use", id: "call1", name: "get_note", input: { id: "note1" } }])
  assert.deepEqual(input.messages[2].content, [{ type: "tool_result", tool_use_id: "call1", content: "Original evidence" }])
  assert.equal((input.messages[0].content as { type: string }[])[1].type, "image")
})


test("native Claude streams assemble fragmented tool arguments in the existing wire contract", async () => {
  const key = process.env.ANTHROPIC_API_KEY
  const url = process.env.ANTHROPIC_BASE_URL
  process.env.ANTHROPIC_API_KEY = "test-gateway-only-key"
  process.env.ANTHROPIC_BASE_URL = "https://gateway.example.test/anthropic"
  const events = [
    { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "call1", name: "create_note", input: {} } },
    { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"title":' } },
    { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '"Launch plan"}' } },
    { type: "message_delta", delta: { stop_reason: "tool_use" } },
    { type: "message_stop" },
  ]
  const bytes = new TextEncoder().encode(events.map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""))
  const fetch = mock.method(globalThis, "fetch", async () => new Response(new ReadableStream({ start(controller) {
    for (let offset = 0; offset < bytes.length; offset += 17) controller.enqueue(bytes.slice(offset, offset + 17))
    controller.close()
  } }), { headers: { "Content-Type": "text/event-stream" } }))
  try {
    const response = await anthropicGateway({ messages: [{ role: "user", content: "Build a plan" }] }, "claude-haiku-4-5", true, new AbortController().signal)
    const frames = (await response.text()).trim().split("\n").map(line => JSON.parse(line))
    assert.equal(frames[0].type, "tool_start")
    assert.deepEqual(frames.at(-1).message.tool_calls[0], { id: "call1", type: "function", function: { name: "create_note", arguments: '{"title":"Launch plan"}' } })
  } finally {
    fetch.mock.restore()
    if (key === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = key
    if (url === undefined) delete process.env.ANTHROPIC_BASE_URL; else process.env.ANTHROPIC_BASE_URL = url
  }
})
