const fs = require("fs");
const path = require("path");
const request = require("supertest");
const app = require("../app");

function flattenRequests(collection) {
  return collection.item.flatMap((folder) => folder.item || []);
}

describe("combined API documentation", () => {
  test("serves the combined OpenAPI document", async () => {
    const res = await request(app).get("/api/docs.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.0.3");
    for (const route of [
      "/posts/{id}/summary",
      "/communities",
      "/communities/{name}",
      "/communities/{name}/posts",
      "/feed",
      "/posts/{id}",
      "/posts/{postId}/comments",
      "/posts/{id}/vote",
      "/search",
      "/users/me/votes",
    ]) {
      expect(res.body.paths).toHaveProperty(route);
    }
    expect(res.body.paths["/communities"].get).toBeDefined();
    expect(res.body.paths["/communities/{name}"].patch).toBeDefined();
  });

  test("serves Swagger UI and a Postman request for AI summaries", async () => {
    const ui = await request(app).get("/api/docs/");
    expect(ui.status).toBe(200);
    expect(ui.text).toContain("swagger-ui");

    const collection = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../../docs/postman_collection.json"), "utf8")
    );
    const requests = flattenRequests(collection);
    expect(requests.length).toBeGreaterThanOrEqual(20);
    expect(requests.some((item) => item.name === "POST /posts/{id}/summary")).toBe(true);
    expect(requests.some((item) => item.name === "GET /communities")).toBe(true);
    expect(requests.some((item) => item.name === "PATCH /communities/{name}")).toBe(true);
  });
});
