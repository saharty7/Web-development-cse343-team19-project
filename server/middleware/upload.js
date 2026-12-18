const multer = require("multer");
const AppError = require("../errors/AppError");
const {
  MAX_VIDEO_BYTES,
  isSupportedMediaType,
} = require("../services/media.service");

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: MAX_VIDEO_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!isSupportedMediaType(file.mimetype)) {
      return cb(
        new AppError(
          "VALIDATION_ERROR",
          "Only JPG, PNG, GIF, WEBP images and MP4, WEBM, MOV videos are allowed",
          400
        )
      );
    }
    return cb(null, true);
  },
});

function uploadPostMedia(req, res, next) {
  if (!req.is("multipart/form-data")) {
    return next();
  }
  return upload.single("media")(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return next(
        new AppError("VALIDATION_ERROR", "File must be 25 MB or smaller", 400)
      );
    }
    if (err instanceof multer.MulterError) {
      return next(new AppError("VALIDATION_ERROR", err.message, 400));
    }
    return next(err);
  });
}

module.exports = { uploadPostMedia };
