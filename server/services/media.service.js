const mongoose = require("mongoose");
const AppError = require("../errors/AppError");

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

function isSupportedMediaType(mimetype) {
  return IMAGE_TYPES.has(mimetype) || VIDEO_TYPES.has(mimetype);
}

function getMediaKind(mimetype) {
  if (IMAGE_TYPES.has(mimetype)) return "image";
  if (VIDEO_TYPES.has(mimetype)) return "video";
  return null;
}

function validateMediaFile(file) {
  if (!file) {
    throw new AppError("VALIDATION_ERROR", "Media file is required", 400);
  }
  const kind = getMediaKind(file.mimetype);
  if (!kind) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Only JPG, PNG, GIF, WEBP images and MP4, WEBM, MOV videos are allowed",
      400
    );
  }
  const maxBytes = kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    throw new AppError(
      "VALIDATION_ERROR",
      kind === "video"
        ? "Video must be 25 MB or smaller"
        : "Image must be 5 MB or smaller",
      400
    );
  }
  return kind;
}

function getBucket() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new AppError(
      "MEDIA_UNAVAILABLE",
      "Media storage is unavailable without a database connection",
      503
    );
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: "postMedia",
  });
}

async function uploadPostMediaFile(file) {
  const kind = validateMediaFile(file);
  const bucket = getBucket();

  const fileId = await new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(
      file.originalname || `upload.${kind === "video" ? "mp4" : "png"}`,
      {
        metadata: { kind, contentType: file.mimetype },
      }
    );
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve(uploadStream.id));
    uploadStream.end(file.buffer);
  });

  return {
    url: `/api/media/${fileId}`,
    type: kind,
    fileId: String(fileId),
  };
}

async function findMediaFile(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError("MEDIA_NOT_FOUND", "Media not found", 404);
  }

  const bucket = getBucket();
  const objectId = new mongoose.Types.ObjectId(id);
  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  const file = files[0];
  if (!file) {
    throw new AppError("MEDIA_NOT_FOUND", "Media not found", 404);
  }

  return { bucket, objectId, file };
}

module.exports = {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  isSupportedMediaType,
  validateMediaFile,
  uploadPostMediaFile,
  findMediaFile,
};
