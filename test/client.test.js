import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";

import { ApiError, createClient } from "@taigabilling/sdk";

let reply;
let request;
let client;

const server = createServer((incoming, response) => {
  const chunks = [];
  incoming.on("data", (chunk) => chunks.push(chunk));
  incoming.on("end", () => {
    request = {
      authorization: incoming.headers.authorization,
      body: Buffer.concat(chunks).toString(),
      method: incoming.method,
      url: incoming.url,
    };
    response.writeHead(reply.status, { "content-type": "application/json" });
    response.end(JSON.stringify(reply.body));
  });
});

before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  client = createClient({
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    token: "test-key",
  });
});

after(() => server.close());

test("converts request and response fields", async () => {
  reply = {
    body: { billing_note_id: "note", text: "Called payer" },
    status: 200,
  };

  const note = await client.billingNotes.create({
    encounterId: "encounter",
    text: "Called payer",
  });

  assert.equal(request.method, "POST");
  assert.equal(request.url, "/api/billing_notes/v2");
  assert.equal(request.authorization, "Bearer test-key");
  assert.deepEqual(JSON.parse(request.body), {
    encounter_id: "encounter",
    text: "Called payer",
  });
  assert.equal(note.billingNoteId, "note");
});

test("sends query parameters by their wire names", async () => {
  reply = { body: { items: [], next_page_token: "next" }, status: 200 };

  const page = await client.encounters.list({ limit: 10, pageToken: "current" });

  assert.equal(request.url, "/api/encounters/v4?limit=10&page_token=current");
  assert.equal(page.nextPageToken, "next");
});

test("throws ApiError for an error response", async () => {
  reply = { body: { message: "Not allowed" }, status: 403 };

  await assert.rejects(
    client.encounters.get({ encounterId: "encounter" }),
    (error) =>
      error instanceof ApiError &&
      error.status === 403 &&
      error.message === "Not allowed"
  );
});
