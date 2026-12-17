const fs = require("fs");
const path = require("path");
const express = require("express");
const yaml = require("js-yaml");
const swaggerUi = require("swagger-ui-express");

const OPENAPI_PATH = path.resolve(__dirname, "../../docs/openapi.yaml");

function loadOpenApiSpec() {
  const raw = fs.readFileSync(OPENAPI_PATH, "utf8");
  return yaml.load(raw);
}

const router = express.Router();

router.get("/docs.json", (req, res) => {
  res.status(200).json(loadOpenApiSpec());
});

router.use(
  "/docs",
  swaggerUi.serve,
  swaggerUi.setup(null, {
    swaggerOptions: {
      url: "/api/docs.json",
    },
    customSiteTitle: "Threadline API Docs",
  })
);

module.exports = router;
