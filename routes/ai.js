const express = require("express");
const router = express.Router();
const aiController = require("../controllers/aiController.js");

router.post("/stay-search", aiController.staySearch);

module.exports = router;
