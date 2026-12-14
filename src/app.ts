import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import multer from "multer";
import generateResponse from "./generateResponse";
import { upload, MAX_IMAGE_BYTES } from "./middleware/upload";
import { recipeRouter } from "./routes/recipe.route";

const app = express();

// serve static files from public dir
app.use(express.static("public"));
// recipe routes
app.use("/api/recipe", recipeRouter);

app.post(
  "/api/generate-response",
  upload.single("imageInput"),
  async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: "Please select a PNG or JPEG image!" });
      return;
    }

    // call openai model with the img and text
    try {
      const text = await generateResponse(req.file, req.body.textInput);
      res.json({ text });
    } catch (err) {
      console.error(err);
      res
        .status(500)
        .json({ error: "Something went wrong generating the response." });
    }
  },
);

// Multer error handling middleware
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    res.status(status).json({
      error:
        err.code === "LIMIT_FILE_SIZE"
          ? `Image is too large (max ${MAX_IMAGE_BYTES / 1024 / 1024}MB).`
          : "Invalid upload.",
    });
    return;
  } // pass non-multer errors on to the Express default handler
  next(err);
});

export default app;
