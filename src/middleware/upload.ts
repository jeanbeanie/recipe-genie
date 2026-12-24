import multer from "multer";
import { MAX_IMAGE_BYTES } from "../config";

export const upload = multer({
  storage: multer.memoryStorage(), // keep file in memory as a Buffer
  limits: { fileSize: MAX_IMAGE_BYTES },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/png", "image/jpeg"];
    // skip file if its filetype isnt correct
    cb(null, allowed.includes(file.mimetype));
  },
});
