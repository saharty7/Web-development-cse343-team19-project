const fs = require("fs");
const path = require("path");

const models = [
  { name: "USERS", model: require("../models/User"), owner: "Member 1" },
  {
    name: "COMMUNITIES",
    model: require("../models/Community"),
    owner: "Member 2",
  },
  {
    name: "MEMBERSHIPS",
    model: require("../models/Membership"),
    owner: "Member 2",
  },
  { name: "POSTS", model: require("../models/Post"), owner: "Member 4" },
  { name: "COMMENTS", model: require("../models/Comment"), owner: "Member 3" },
  { name: "VOTES", model: require("../models/Vote"), owner: "Member 5" },
];

function mapType(schemaType) {
  if (!schemaType) return "Mixed";
  if (schemaType.instance === "ObjectId") return "ObjectId";
  if (schemaType.instance === "String") return "String";
  if (schemaType.instance === "Number") return "Number";
  if (schemaType.instance === "Date") return "Date";
  if (schemaType.instance === "Boolean") return "Boolean";
  if (schemaType.instance === "Array") return "Array";
  return schemaType.instance || "Mixed";
}

function formatEntity({ name, model }) {
  const lines = [`    ${name} {`];
  const uniquePaths = new Set();

  for (const [fields, options] of model.schema.indexes()) {
    const keys = Object.keys(fields);
    if (options?.unique && keys.length === 1) uniquePaths.add(keys[0]);
  }

  for (const [fieldName, schemaType] of Object.entries(model.schema.paths)) {
    if (fieldName === "__v") continue;
    const typeName = mapType(schemaType);
    const keyTag =
      fieldName === "_id"
        ? " PK"
        : schemaType.options?.ref
          ? " FK"
          : schemaType.options?.unique || uniquePaths.has(fieldName)
            ? " UK"
            : "";
    const reference = schemaType.options?.ref
      ? ` "ref: ${schemaType.options.ref}"`
      : "";
    lines.push(
      `        ${typeName} ${fieldName.replace(/\./g, "_")}${keyTag}${reference}`
    );
  }

  lines.push("    }");
  return lines.join("\n");
}

function indexDescription(model) {
  const indexes = [];
  for (const [fields, options] of model.schema.indexes()) {
    const description = Object.entries(fields)
      .map(([field, direction]) => `${field}:${direction}`)
      .join(", ");
    indexes.push(options?.unique ? `unique(${description})` : `(${description})`);
  }
  return indexes.join("; ") || "_id";
}

const mermaid = `erDiagram
${models.map(formatEntity).join("\n\n")}

    USERS ||--o{ COMMUNITIES : "creates (creatorId)"
    USERS ||--o{ MEMBERSHIPS : "joins"
    COMMUNITIES ||--o{ MEMBERSHIPS : "has members"
    USERS ||--o{ POSTS : "authors"
    COMMUNITIES ||--o{ POSTS : "contains"
    POSTS ||--o{ COMMENTS : "has comments"
    USERS ||--o{ COMMENTS : "writes"
    COMMENTS ||--o{ COMMENTS : "replies to (parentId)"
    USERS ||--o{ VOTES : "casts"
    POSTS ||--o{ VOTES : "receives"
`;

const docsDir = path.resolve(__dirname, "../../docs");
fs.writeFileSync(path.join(docsDir, "erd.mmd"), mermaid);

const rows = models.map(
  ({ name, model, owner }) =>
    `| \`${name.toLowerCase()}\` | Implemented (${owner}) | ${indexDescription(model)} |`
);
const markdown = `# Database Schema (ERD)

Generated from all six active Mongoose models in \`server/models/\`: User, Community, Membership, Post, Comment, and Vote. Comments and votes are implemented collections, not planned placeholders.

\`\`\`mermaid
${mermaid}\`\`\`

## Collections and Indexes

| Collection | Ownership | Indexes |
| --- | --- | --- |
${rows.join("\n")}
`;

fs.writeFileSync(path.join(docsDir, "erd.md"), markdown);
console.log("Generated docs/erd.mmd and docs/erd.md from six active models");
