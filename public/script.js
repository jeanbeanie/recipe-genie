const form = document.querySelector("#myForm");
const imageInput = document.querySelector("#imageInput");
const imageSelectedDisplay = document.querySelector("#imageSelectedDisplay");
const imagePreview = document.querySelector("#imagePreview");
const responseContent = document.querySelector("#responseContent");
const submitBtn = document.querySelector("#submitBtn");

let previewUrl = null;

const ALLOWED_TYPES = ["image/png", "image/jpeg"];

// update file label and preview if input changes
imageInput.addEventListener("change", () => {
  // free memory held by previous preview if there is one
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  const file = imageInput.files[0];

  if (file && ALLOWED_TYPES.includes(file.type)) {
    imageSelectedDisplay.textContent = file.name;
    previewUrl = URL.createObjectURL(file);
    imagePreview.src = previewUrl;
    imagePreview.classList.add("visible");
  } else {
    //nothing valid to show
    imagePreview.removeAttribute("src");
    imagePreview.classList.remove("visible");

    if (file) {
      // file picked but is wrong file type
      imageInput.value = "";
      imageSelectedDisplay.textContent = "Please choose a PNG or JPEG image!";
    } else {
      imageSelectedDisplay.textContent = "No file selected.";
    }
  }
});

/* RECIPE CARD CREATION */
function el(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderRecipe(recipe) {
  const card = el("article");
  card.append(
    el("h2", recipe.title),
    el("p", recipe.description),
    el(
      "p",
      `Serves ${recipe.servings} · Prep ${recipe.prepMinutes}m · Cook ${recipe.cookMinutes}m`,
    ),
  );

  const ingredients = el("ul");
  for (const ing of recipe.ingredients) {
    const amount = ing.quantity === null ? "" : `${ing.quantity} ${ing.unit ?? ""} `;
    ingredients.append(el("li", `${amount}${ing.item}`));
  }
  card.append(el("h3", "Ingredients"), ingredients);

  const steps = el("ol");
  for (const step of recipe.steps) {
    steps.append(el("li", step));
  }
  card.append(el("h3", "Steps"), steps);

  const notes = el("ul");
  for (const note of recipe.notes) {
    notes.append(el("li", note));
  }
  card.append(el("h3", "Notes"), notes);

  return card;
}

// main form handler
form.addEventListener("submit", async (e) => {
  e.preventDefault(); // stop page reload

  responseContent.textContent = "Thinking...";
  submitBtn.disabled = true;

  // grabs all inputs using their 'name'
  const formData = new FormData(form);

  try {
    const response = await fetch("/api/recipe", {
      method: "POST",
      body: formData,
    });
    const data = await response.json().catch(() => ({}));

    if (response.ok) {
      responseContent.replaceChildren(renderRecipe(data.recipe));
    } else {
      responseContent.textContent = data.error?.message ?? "Something went wrong.";
    }
  } catch (err) {
    responseContent.textContent = `Request failed: ${String(err)}`;
  } finally {
    submitBtn.disabled = false;
  }
});
