const themeBtn = document.querySelector(".theme-btn");
const icon = document.querySelector(".fa-solid");
const form = document.getElementById("custom-theme-section");
const themeText = document.getElementById("theme-text");
const input = document.getElementById("custom-theme");
const addBtn = document.getElementById("id");
const quoteImg = document.getElementById("quote-img");
const quoteDateEl = document.querySelector(".date");
const quoteTextEl = document.querySelector(".quote");

const WORKER_URL = "https://generateimages.mmabizzinfo.workers.dev/";
const GEMINI_API_KEY = ""; /* You can leave it here for local teating.
 															I moved it to a Netlify Function before deploying.
													 */

const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${GEMINI_API_KEY}`;

let currentObjectUrl = null;

/* 1. DATE FORMATTER ("december 26, saturday:") */
function getFormattedDate() {
  const now = new Date();
  const month = now
    .toLocaleDateString("en-US", { month: "long" })
    .toLowerCase();
  const day = now.getDate();
  const weekday = now
    .toLocaleDateString("en-US", { weekday: "long" })
    .toLowerCase();
  return `${month} ${day}, ${weekday}:`;
}

function getTodayKey() {
  return new Date().toISOString().split("T")[0]; // e.g., "2026-12-26"
}

const DAILY_THEMES = [
  "deep gratitude and thankfulness for how far you have come",
  "uplifting encouragement to keep pushing forward on your goals",
  "a warm, grounded perspective on life and trusting your own timing",
  "celebrating small everyday wins and staying hopeful about what is ahead",
  "courage, resilience, and reminding yourself that your hard work matters",
  "appreciating the people, lessons, and second chances shaping your life",
];

function getDailyTheme() {
  const dayIndex = new Date().getDate() % DAILY_THEMES.length;
  return DAILY_THEMES[dayIndex];
}

/* 2. GEMINI PROMPT BUILDER */
function buildPrompt(customTheme, formattedDate) {
  const dailyTheme = getDailyTheme();
  const focus = customTheme
    ? `written to encourage someone working as a ${customTheme}, centered on ${dailyTheme}`
    : `about life, centered on ${dailyTheme}`;

  return `
You are writing a daily uplifting status message and visual direction in the style of WordsCocoon.
Today's date is ${formattedDate}.
Write a heartfelt, encouraging reflection ${focus}.


Return ONLY valid JSON with two keys: "quote" and "imagePrompt".


Rules for "quote":
- Strictly 4 to 6 words, all lowercase, warm, uplifting, and grounded.
- Focus on gratitude, real-life encouragement, perseverance, or hope.
- DO NOT use clichés about "silence", "stillness", "quiet", or "light".
- Do not include quotation marks or the date.


Rules for "imagePrompt":
- Wide-angle environmental photograph where the setting is the main focus and a human figure is small in the mid-to-far distance, blending naturally into the scene (NEVER a close-up or medium portrait).
- Vary the person's angle naturally: facing forward, walking in side profile, or three-quarter view (DO NOT make their back turned to the camera).
- Everyday candid moments (e.g., someone walking across a wide city plaza, sitting on steps reading, jogging along a riverside path, waiting near a street corner, or carrying a bag past neighborhood shops).
- End with: "wide-angle 28mm lens, 35mm analog film photography, Kodak Portra 400, natural overcast daylight, muted desaturated colors, subtle film grain, soft focus, candid unposed photography, no text".
`;
}

/* 3. GEMINI TEXT AND PROMPT GENERATOR */
async function generateQuoteAndPrompt(customTheme, formattedDate) {
  const prompt = buildPrompt(customTheme, formattedDate);

  const response = await fetch(GEMINI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;
  return JSON.parse(rawJson);
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result); // Returns "data:image/png;base64,..."
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/* 4. CLOUDFLARE WORKER IMAGE GENERATOR */
async function generateImage(themePrompt) {
  const response = await fetch(WORKER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: themePrompt }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Cloudflare error: ${errorText}`);
  }

  const imageBlob = await response.blob();
  const base64Image = await blobToBase64(imageBlob);
  quoteImg.src = base64Image;
  return base64Image;
}

async function loadDailyCard(customTheme = "") {
  const formattedDate = getFormattedDate();
  if (quoteDateEl) quoteDateEl.textContent = formattedDate;

  const cacheKey = `dailyCard_${getTodayKey()}_${customTheme.toLowerCase() || "general"}`;
  const cachedCard = localStorage.getItem(cacheKey);

  try {
    if (addBtn) addBtn.disabled = true;

    // If today's quote AND image are already saved, load them immediately!
    if (cachedCard) {
      const { quote, imageData } = JSON.parse(cachedCard);
      if (quoteTextEl) quoteTextEl.textContent = quote.toLowerCase();
      if (quoteImg && imageData) quoteImg.src = imageData;
      return;
    }

    // Otherwise, generate both once and save them for the rest of the day
    const { quote, imagePrompt } = await generateQuoteAndPrompt(
      customTheme,
      formattedDate,
    );
    if (quoteTextEl) quoteTextEl.textContent = quote.toLowerCase();

    const imageData = await generateImage(imagePrompt);
    localStorage.setItem(cacheKey, JSON.stringify({ quote, imageData }));
  } catch (error) {
    console.error(error);
    if (quoteTextEl) quoteTextEl.textContent = "this too, shall pass.";
  } finally {
    if (addBtn) addBtn.disabled = false;
  }
}

/* 6. TOGGLE & FORM HANDLERS */
function handleToggle() {
  const isTurningOn = icon.className.includes("fa-toggle-off");

  if (isTurningOn) {
    icon.className = "fa-solid fa-toggle-on";
    form.classList.add("show");
    themeText.textContent = "Custom";
    localStorage.setItem("quoteMode", "custom");

    const savedCustomTheme = localStorage.getItem("savedCustomTheme") || "";
    input.value = savedCustomTheme;
    if (savedCustomTheme) loadDailyCard(savedCustomTheme);
  } else {
    icon.className = "fa-solid fa-toggle-off";
    form.classList.remove("show");
    themeText.textContent = "General";
    localStorage.setItem("quoteMode", "general");
    loadDailyCard("");
  }
}

async function handleFormSubmit(e) {
  e.preventDefault();
  const customTheme = input.value.trim();
  if (!customTheme) return;

  localStorage.setItem("savedCustomTheme", customTheme);
  await loadDailyCard(customTheme);
}

themeBtn.addEventListener("click", handleToggle);
form.addEventListener("submit", handleFormSubmit);

/* 7. INITIALIZE ON PAGE LOAD */
window.addEventListener("DOMContentLoaded", () => {
  const savedMode = localStorage.getItem("quoteMode");
  const savedCustomTheme = localStorage.getItem("savedCustomTheme") || "";

  if (savedMode === "custom") {
    icon.className = "fa-solid fa-toggle-on";
    form.classList.add("show");
    themeText.textContent = "Custom";
    input.value = savedCustomTheme;
    loadDailyCard(savedCustomTheme);
  } else {
    loadDailyCard("");
  }
});

const downloadBtn = document.getElementById("download-btn");
const shareBtn = document.getElementById("share-btn");

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  const lines = [];

  for (const word of words) {
    const testLine = line + word + " ";
    if (ctx.measureText(testLine).width > maxWidth && line !== "") {
      lines.push(line.trim());
      line = word + " ";
    } else {
      line = testLine;
    }
  }
  lines.push(line.trim());

  // Draw bottom-up so multi-line quotes never clip off the bottom edge
  let currentY = y - (lines.length - 1) * lineHeight;
  for (const l of lines) {
    ctx.fillText(l, x, currentY);
    currentY += lineHeight;
  }
}

async function waitForImage(img) {
  if (!img.src) {
    throw new Error("No image source available");
  }

  if (img.complete && img.naturalWidth > 0) {
    return;
  }

  await img.decode();

  if (!img.naturalWidth) {
    throw new Error("Image failed to load");
  }
}

async function renderCardToBlob() {
  await waitForImage(quoteImg);

  const canvas = document.createElement("canvas");
  const size = 1024;

  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");

  // Continue with your existing rendering code...

  // 1. Draw the 1024x1024 image with your film filter
  ctx.filter = "contrast(0.92) brightness(0.85) saturate(0.75) blur(0.5px)";
  ctx.drawImage(quoteImg, 0, 0, size, size);
  ctx.filter = "none";

  // 2. Draw your exact evening vignette gradient
  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0.38)");
  gradient.addColorStop(0.55, "rgba(0, 0, 0, 0.52)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0.90)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  // 3. Draw Date & Quote centered near the bottom
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";

  const dateText = quoteDateEl.textContent;
  const quoteText = quoteTextEl.textContent;

  ctx.font = 'italic 34px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(dateText, size / 2, size - 140);

  ctx.font = '46px "Cormorant Garamond", Georgia, serif';
  wrapText(ctx, quoteText, size / 2, size - 85, size - 120, 54);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/* Download PNG */
downloadBtn.addEventListener("click", async () => {
  try {
    const blob = await renderCardToBlob();

    if (!blob) {
      throw new Error("Canvas could not generate PNG");
    }

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `daily-quote-${getTodayKey()}.png`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 10000);
  } catch (err) {
    console.error("Download failed:", err);
    alert("Unable to download the quote image.");
  }
});

/* Share (Native Image Share on Mobile + WhatsApp Text Fallback on Desktop) */
shareBtn.addEventListener("click", async () => {
  const shareText = `${quoteDateEl.textContent}\n"${quoteTextEl.textContent}"`;

  try {
    const blob = await renderCardToBlob();

    if (!blob) {
      throw new Error("Canvas could not generate PNG");
    }

    const file = new File([blob], `daily-quote-${getTodayKey()}.png`, {
      type: "image/png",
    });

    // Android's native sharing menu
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: "Daily Quote",
        text: shareText,
        files: [file],
      });

      return;
    }

    // Text fallback for unsupported browsers
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, "_blank");
  } catch (err) {
    if (err.name === "AbortError") return;

    console.error("Sharing failed:", err);
    alert("Unable to share this quote. Please try again.");
  }
});
