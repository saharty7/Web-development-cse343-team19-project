const Post = require("../models/Post");

// Member 4 owns the Post schema. This accessor keeps the AI service coupled to
// the merged model without defining or duplicating that schema in this PR.
module.exports = () => Post;
