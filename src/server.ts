import "./env";
import { createApp } from "./app";
import { mockRecipeLlm } from "./fixtures/recipeLlm.fixture";

// P6 replaces the mock with the OpenAI implementation.
const app = createApp({ llm: mockRecipeLlm });

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
