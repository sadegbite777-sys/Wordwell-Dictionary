const form = document.querySelector("#search-form");
const input = document.querySelector("#word-input");
const welcomeCard = document.querySelector("#welcome-card");
const loadingCard = document.querySelector("#loading-card");
const errorCard = document.querySelector("#error-card");
const resultCard = document.querySelector("#result-card");
const soundToggle = document.querySelector("#sound-toggle");
const settingsStatus = document.querySelector("#settings-status");
let soundEnabled = false;
let soundContext;

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
})[character]);

function getWordDetails(entries) {
  const phonetic = entries.find((entry) => entry.phonetic)?.phonetic
    || entries.flatMap((entry) => entry.phonetics || []).find((item) => item.text)?.text
    || "Pronunciation not provided";
  const audio = entries.flatMap((entry) => entry.phonetics || []).find((item) => item.audio)?.audio;
  const meanings = [];
  const synonyms = new Set();
  const antonyms = new Set();

  entries.forEach((entry) => {
    (entry.meanings || []).forEach((meaning) => {
      const definitions = (meaning.definitions || []).map((definition) => {
        (definition.synonyms || []).forEach((word) => synonyms.add(word));
        (definition.antonyms || []).forEach((word) => antonyms.add(word));
        return definition;
      });
      (meaning.synonyms || []).forEach((word) => synonyms.add(word));
      (meaning.antonyms || []).forEach((word) => antonyms.add(word));
      if (definitions.length) meanings.push({ partOfSpeech: meaning.partOfSpeech, definitions });
    });
  });

  return { phonetic, audio, meanings, synonyms: [...synonyms], antonyms: [...antonyms] };
}

function renderWord(word, details) {
  const meaningsMarkup = details.meanings.map((meaning) => `
    <section class="meaning-group">
      <div class="part-of-speech">${escapeHtml(meaning.partOfSpeech || "word")}</div>
      <ol class="definition-list">
        ${meaning.definitions.slice(0, 4).map((definition) => `
          <li>
            <p>${escapeHtml(definition.definition)}</p>
            ${definition.example ? `<blockquote>“${escapeHtml(definition.example)}”</blockquote>` : ""}
          </li>
        `).join("")}
      </ol>
    </section>
  `).join("");

  const wordList = (words, emptyText, className) => words.length
    ? words.slice(0, 12).map((item) => `<span class="word-chip ${className}">${escapeHtml(item)}</span>`).join("")
    : `<span class="muted-copy">${emptyText}</span>`;

  resultCard.innerHTML = `
    <div class="result-header">
      <div>
        <div class="result-kicker">WORD EXPLORER</div>
        <h2>${escapeHtml(word)}</h2>
        <div class="phonetic-line"><span class="phonetic">${escapeHtml(details.phonetic)}</span><span class="phonetic-label">phonetic transcription</span></div>
      </div>
      <button class="speak-button" id="speak-button" type="button" aria-label="Hear ${escapeHtml(word)} pronounced">
        <span class="speaker-icon" aria-hidden="true">▶</span>
        <span>Hear it</span>
      </button>
    </div>
    <div class="result-body">
      <div class="definitions-column">
        <div class="content-label">MEANING &amp; EXPLANATION</div>
        ${meaningsMarkup || '<p class="muted-copy">No definition details were provided for this entry.</p>'}
      </div>
      <aside class="word-relations">
        <section>
          <div class="content-label">SYNONYMS</div>
          <div class="chip-list">${wordList(details.synonyms, "No synonyms listed for this entry.", "synonym-chip")}</div>
        </section>
        <section>
          <div class="content-label">ANTONYMS</div>
          <div class="chip-list">${wordList(details.antonyms, "No antonyms listed for this entry.", "antonym-chip")}</div>
        </section>
        <div class="source-note"><span aria-hidden="true">✦</span> From the English dictionary</div>
      </aside>
    </div>
  `;
  resultCard.classList.remove("hidden");

  document.querySelector("#speak-button").addEventListener("click", () => {
    if (details.audio) {
      const audio = new Audio(details.audio);
      audio.play().catch(() => speakWithBrowser(word));
      return;
    }
    speakWithBrowser(word);
  });
}

function speakWithBrowser(word) {
  if (!("speechSynthesis" in window)) {
    showError("Audio pronunciation is not available in this browser.");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = "en-US";
  window.speechSynthesis.speak(utterance);
}

function playGameSound(correct) {
  if (!soundEnabled) return;
  if (!window.AudioContext) {
    settingsStatus.textContent = "Game sounds are not supported by this browser.";
    return;
  }

  try {
    soundContext = soundContext || new AudioContext();
    const oscillator = soundContext.createOscillator();
    const volume = soundContext.createGain();
    const now = soundContext.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(correct ? 660 : 290, now);
    if (correct) oscillator.frequency.setValueAtTime(880, now + 0.11);
    volume.gain.setValueAtTime(0.0001, now);
    volume.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + (correct ? 0.23 : 0.18));
    oscillator.connect(volume);
    volume.connect(soundContext.destination);
    oscillator.start(now);
    oscillator.stop(now + (correct ? 0.24 : 0.19));
  } catch {
    settingsStatus.textContent = "Game sounds could not be played in this browser.";
  }
}

function showError(message) {
  errorCard.textContent = message;
  errorCard.classList.remove("hidden");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const word = input.value.trim();
  if (!word) return;

  welcomeCard.classList.add("hidden");
  resultCard.classList.add("hidden");
  errorCard.classList.add("hidden");
  loadingCard.classList.remove("hidden");

  try {
    const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`);
    if (response.status === 404) throw new Error(`We couldn't find “${word}”. Check the spelling and try another word.`);
    if (!response.ok) throw new Error("The dictionary is having trouble right now. Please try again in a moment.");
    const entries = await response.json();
    if (!Array.isArray(entries) || !entries.length) throw new Error("No dictionary entry was returned. Try another word.");
    renderWord(entries[0].word || word, getWordDetails(entries));
  } catch (error) {
    showError(error instanceof TypeError
      ? "We couldn't reach the dictionary. Check your internet connection and try again."
      : error.message);
  } finally {
    loadingCard.classList.add("hidden");
  }
});

const trueFalseQuestions = [
  { word: "tiny", definition: "very small in size", isTrue: true },
  { word: "ancient", definition: "belonging to the very distant past", isTrue: true },
  { word: "generous", definition: "unwilling to share with others", isTrue: false, correction: "Generous means willing to give or share." },
  { word: "whisper", definition: "to speak very quietly", isTrue: true },
  { word: "fragile", definition: "strong and difficult to break", isTrue: false, correction: "Fragile means easily broken or damaged." },
  { word: "enormous", definition: "very large", isTrue: true },
  { word: "swift", definition: "moving or happening quickly", isTrue: true },
  { word: "drowsy", definition: "feeling full of energy and wide awake", isTrue: false, correction: "Drowsy means sleepy or tired." },
  { word: "observe", definition: "to watch something carefully", isTrue: true },
  { word: "narrow", definition: "having a small distance from side to side", isTrue: true },
  { word: "predict", definition: "to explain something that happened long ago", isTrue: false, correction: "Predict means to say what may happen in the future." },
  { word: "cheerful", definition: "happy and positive", isTrue: true },
  { word: "purchase", definition: "to sell something to another person", isTrue: false, correction: "Purchase means to buy something." },
  { word: "silent", definition: "making very little or no sound", isTrue: true },
  { word: "assist", definition: "to help someone", isTrue: true }
];

const diagramQuestions = [
  { word: "Triangle", shape: "triangle", options: ["Triangle", "Rectangle", "Circle"] },
  { word: "Circle", shape: "circle", options: ["Oval", "Circle", "Square"] },
  { word: "Square", shape: "square", options: ["Diamond", "Square", "Pentagon"] },
  { word: "Rectangle", shape: "rectangle", options: ["Rectangle", "Triangle", "Hexagon"] },
  { word: "Star", shape: "star", options: ["Star", "Heart", "Oval"] },
  { word: "Oval", shape: "oval", options: ["Circle", "Oval", "Trapezoid"] },
  { word: "Pentagon", shape: "pentagon", options: ["Hexagon", "Diamond", "Pentagon"] },
  { word: "Hexagon", shape: "hexagon", options: ["Octagon", "Hexagon", "Pentagon"] },
  { word: "Diamond", shape: "diamond", options: ["Diamond", "Parallelogram", "Square"] },
  { word: "Heart", shape: "heart", options: ["Heart", "Star", "Circle"] },
  { word: "Trapezoid", shape: "trapezoid", options: ["Rectangle", "Trapezoid", "Triangle"] },
  { word: "Parallelogram", shape: "parallelogram", options: ["Diamond", "Parallelogram", "Trapezoid"] }
];

const partsQuestions = [
  { word: "teacher", answer: "Noun", options: ["Noun", "Verb", "Adjective"], clue: "A person, place, thing, or idea." },
  { word: "they", answer: "Pronoun", options: ["Pronoun", "Noun", "Adverb"], clue: "A word used in place of a noun." },
  { word: "dance", answer: "Verb", options: ["Verb", "Adjective", "Preposition"], clue: "An action or a state of being." },
  { word: "bright", answer: "Adjective", options: ["Adjective", "Noun", "Conjunction"], clue: "A word that describes a noun." },
  { word: "slowly", answer: "Adverb", options: ["Adverb", "Pronoun", "Verb"], clue: "A word that can describe how an action is done." },
  { word: "under", answer: "Preposition", options: ["Preposition", "Interjection", "Noun"], clue: "A word that shows a relationship, often in place or time." },
  { word: "although", answer: "Conjunction", options: ["Conjunction", "Verb", "Adjective"], clue: "A word that connects words or parts of a sentence." },
  { word: "wow", answer: "Interjection", options: ["Interjection", "Adverb", "Pronoun"], clue: "A word or phrase that expresses a sudden feeling." },
  { word: "kindness", answer: "Noun", options: ["Noun", "Preposition", "Verb"], clue: "An idea or quality that can be named." },
  { word: "we", answer: "Pronoun", options: ["Pronoun", "Adjective", "Conjunction"], clue: "A word used in place of the names of the speaker and others." }
];

const synonymQuestions = [
  { word: "happy", answer: "cheerful", options: ["cheerful", "angry", "sleepy"] },
  { word: "begin", answer: "start", options: ["finish", "start", "pause"] },
  { word: "large", answer: "big", options: ["tiny", "narrow", "big"] },
  { word: "quick", answer: "swift", options: ["swift", "late", "still"] },
  { word: "silent", answer: "quiet", options: ["noisy", "quiet", "rough"] },
  { word: "clever", answer: "smart", options: ["careless", "smart", "gentle"] },
  { word: "assist", answer: "help", options: ["help", "hinder", "hide"] },
  { word: "simple", answer: "easy", options: ["complex", "easy", "formal"] },
  { word: "brave", answer: "courageous", options: ["fearful", "courageous", "calm"] },
  { word: "gift", answer: "present", options: ["present", "request", "message"] },
  { word: "reply", answer: "answer", options: ["question", "answer", "forget"] },
  { word: "choose", answer: "select", options: ["select", "share", "change"] },
  { word: "story", answer: "tale", options: ["rule", "tale", "list"] },
  { word: "beautiful", answer: "lovely", options: ["lovely", "plain", "broken"] },
  { word: "cold", answer: "chilly", options: ["warm", "chilly", "dry"] },
  { word: "repair", answer: "fix", options: ["break", "fix", "move"] },
  { word: "angry", answer: "cross", options: ["cross", "pleased", "tired"] },
  { word: "idea", answer: "thought", options: ["thought", "object", "sound"] },
  { word: "neat", answer: "tidy", options: ["messy", "tidy", "heavy"] },
  { word: "unusual", answer: "strange", options: ["ordinary", "strange", "familiar"] }
];

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

const gameModes = {
  "true-false": {
    number: "01",
    category: "QUICK THINK",
    title: "True or false?",
    description: "Read the definition and decide if it matches the word.",
    questions: trueFalseQuestions,
    formatQuestion: (question) => `“<strong>${escapeHtml(question.word)}</strong>” means ${escapeHtml(question.definition)}.`,
    options: ["True", "False"],
    getAnswer: (question) => question.isTrue ? "True" : "False",
    feedback: (question, correct) => correct
      ? "That's right — nice work!"
      : `Not quite. ${question.correction || "That definition is correct."}`
  },
  shapes: {
    number: "02",
    category: "LOOK & LEARN",
    title: "What do you see?",
    description: "Study the diagram and choose the shape it represents.",
    questions: diagramQuestions,
    formatQuestion: (question) => `<div class="diagram-stage">${shapeMarkup(question.shape)}</div><p class="diagram-instruction">Which shape is shown?</p>`,
    options: (question) => question.options,
    getAnswer: (question) => question.word,
    feedback: (question, correct) => correct
      ? `Correct — that's a ${question.word.toLowerCase()}!`
      : `Good try! This diagram is a ${question.word.toLowerCase()}.`
  },
  parts: {
    number: "03",
    category: "GRAMMAR GROOVE",
    title: "Name that word type",
    description: "Use the clue to identify the part of speech.",
    questions: partsQuestions,
    formatQuestion: (question) => `<div class="type-word">${escapeHtml(question.word)}</div><p class="type-clue">${escapeHtml(question.clue)}</p>`,
    options: (question) => question.options,
    getAnswer: (question) => question.answer,
    feedback: (question, correct) => correct
      ? `Exactly! “${question.word}” is a ${question.answer.toLowerCase()}.`
      : `“${question.word}” is a ${question.answer.toLowerCase()}.`
  },
  synonyms: {
    number: "04",
    category: "WORD CONNECTIONS",
    title: "Find the synonym",
    description: "Choose the word that means the same, or nearly the same.",
    questions: synonymQuestions,
    formatQuestion: (question) => `Which word is closest in meaning to <strong>“${escapeHtml(question.word)}”</strong>?`,
    options: (question) => question.options,
    getAnswer: (question) => question.answer,
    feedback: (question, correct) => correct
      ? `Yes — “${question.answer}” is a synonym for “${question.word}”.`
      : `The best match is “${question.answer}”.`
  }
};

function shapeMarkup(shape) {
  const common = 'fill="#e8a94b" stroke="#b87725" stroke-width="3" stroke-linejoin="round"';
  const shapes = {
    triangle: `<polygon points="100,26 174,154 26,154" ${common}/>`,
    circle: `<circle cx="100" cy="94" r="67" ${common}/>`,
    square: `<rect x="34" y="28" width="132" height="132" rx="8" ${common}/>`,
    rectangle: `<rect x="24" y="52" width="152" height="86" rx="8" ${common}/>`,
    star: `<polygon points="100,20 119,72 174,74 131,108 146,162 100,131 54,162 69,108 26,74 81,72" ${common}/>`,
    oval: `<ellipse cx="100" cy="94" rx="76" ry="51" ${common}/>`,
    pentagon: `<polygon points="100,22 174,77 146,162 54,162 26,77" ${common}/>`,
    hexagon: `<polygon points="59,28 141,28 180,94 141,160 59,160 20,94" ${common}/>`,
    diamond: `<polygon points="100,20 174,94 100,168 26,94" ${common}/>`,
    heart: `<path d="M100 164 35 101C-5 60 51 18 100 61c49-43 105-1 65 40z" ${common}/>`,
    trapezoid: `<polygon points="57,32 143,32 178,156 22,156" ${common}/>`,
    parallelogram: `<polygon points="62,32 178,32 138,156 22,156" ${common}/>`
  };
  return `<svg viewBox="0 0 200 190" role="img" aria-label="Shape diagram">${shapes[shape]}</svg>`;
}

const gameState = Object.fromEntries(Object.entries(gameModes).map(([id, mode]) => [id, {
  questions: shuffle(mode.questions),
  index: 0,
  score: 0,
  answered: false,
  complete: false
}]));

let activeGame = "true-false";
const gameTabs = [...document.querySelectorAll(".game-tab")];
const gamePanel = document.querySelector("#game-board");
const questionElement = document.querySelector("#game-question");
const optionsElement = document.querySelector("#game-options");
const feedbackElement = document.querySelector("#game-feedback");
const nextButton = document.querySelector("#game-next");
const shuffleButton = document.querySelector("#shuffle-questions");
const mainTabs = [...document.querySelectorAll("[data-main-tab]")];
const mainPanels = [...document.querySelectorAll(".app-panel")];

function activateMainPanel(panelName, focusTab, scrollToTop = true) {
  const selectedPanel = document.querySelector(`#panel-${panelName}`);
  if (!selectedPanel) return;

  mainPanels.forEach((panel) => {
    const selected = panel === selectedPanel;
    panel.hidden = !selected;
    panel.classList.toggle("hidden", !selected);
  });
  mainTabs.forEach((tab) => {
    const selected = tab.dataset.mainTab === panelName;
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focusTab) tab.focus();
  });
  if (scrollToTop) window.scrollTo({ top: 0, behavior: "smooth" });
}

function activateGame(gameId, focusTab) {
  activeGame = gameId;
  const mode = gameModes[gameId];
  gameTabs.forEach((tab) => {
    const selected = tab.dataset.game === gameId;
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focusTab) tab.focus();
  });
  gamePanel.setAttribute("aria-labelledby", `tab-${gameId}`);
  document.querySelector("#game-category").textContent = `GAME ${mode.number} · ${mode.category}`;
  document.querySelector("#game-title").textContent = mode.title;
  document.querySelector("#game-description").textContent = mode.description;
  renderGame();
}

function renderGame() {
  const mode = gameModes[activeGame];
  const state = gameState[activeGame];
  const total = mode.questions.length;
  document.querySelector("#game-round").textContent = state.complete
    ? `ROUND COMPLETE · ${total} QUESTIONS`
    : `QUESTION ${state.index + 1} / ${total}`;
  document.querySelector("#game-score").textContent = `${state.score} correct`;
  document.querySelector("#game-progress-fill").style.width = `${(state.complete ? total : state.index) / total * 100}%`;
  feedbackElement.textContent = "";
  feedbackElement.className = "quiz-feedback";
  nextButton.classList.add("hidden");
  optionsElement.innerHTML = "";

  if (state.complete) {
    questionElement.innerHTML = `<div class="completion-mark" aria-hidden="true">✦</div><h4>Round complete!</h4><p>You got <strong>${state.score} out of ${total}</strong> right. Ready for another go?</p>`;
    nextButton.innerHTML = `Play again <span aria-hidden="true">↻</span>`;
    nextButton.classList.remove("hidden");
    return;
  }

  const question = state.questions[state.index];
  questionElement.innerHTML = mode.formatQuestion(question);
  const options = typeof mode.options === "function" ? mode.options(question) : mode.options;
  shuffle(options).forEach((option) => {
    const button = document.createElement("button");
    button.className = "quiz-option";
    button.type = "button";
    button.textContent = option;
    button.dataset.option = option;
    button.addEventListener("click", () => answerQuestion(button, question, mode, state));
    optionsElement.append(button);
  });
}

function answerQuestion(selectedButton, question, mode, state) {
  if (state.answered || state.complete) return;
  state.answered = true;
  const correctAnswer = mode.getAnswer(question);
  const correct = selectedButton.dataset.option === correctAnswer;
  if (correct) state.score += 1;
  playGameSound(correct);

  [...optionsElement.querySelectorAll(".quiz-option")].forEach((button) => {
    button.disabled = true;
    if (button.dataset.option === correctAnswer) button.classList.add("correct");
    else if (button === selectedButton) button.classList.add("incorrect");
  });
  document.querySelector("#game-score").textContent = `${state.score} correct`;
  feedbackElement.textContent = mode.feedback(question, correct);
  feedbackElement.classList.add(correct ? "feedback-correct" : "feedback-incorrect");
  const isLastQuestion = state.index === state.questions.length - 1;
  nextButton.innerHTML = isLastQuestion
    ? `See results <span aria-hidden="true">→</span>`
    : `Next question <span aria-hidden="true">→</span>`;
  nextButton.classList.remove("hidden");
}

gameTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => activateGame(tab.dataset.game));
  tab.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === "Home" ? 0
      : event.key === "End" ? gameTabs.length - 1
        : (index + (event.key === "ArrowRight" ? 1 : -1) + gameTabs.length) % gameTabs.length;
    activateGame(gameTabs[nextIndex].dataset.game, true);
  });
});

mainTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => activateMainPanel(tab.dataset.mainTab));
  tab.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === "Home" ? 0
      : event.key === "End" ? mainTabs.length - 1
        : (index + (event.key === "ArrowRight" ? 1 : -1) + mainTabs.length) % mainTabs.length;
    activateMainPanel(mainTabs[nextIndex].dataset.mainTab, true);
  });
});

document.querySelectorAll("[data-open-panel]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    activateMainPanel(link.dataset.openPanel);
  });
});

try {
  soundEnabled = localStorage.getItem("wordwell.soundEnabled") === "true";
} catch {
  settingsStatus.textContent = "Sound settings are available for this visit; browser storage is blocked.";
}
soundToggle.checked = soundEnabled;
if (settingsStatus.textContent === "Sound effects are off.") {
  settingsStatus.textContent = soundEnabled ? "Sound effects are on." : "Sound effects are off.";
}

soundToggle.addEventListener("change", () => {
  soundEnabled = soundToggle.checked;
  settingsStatus.textContent = soundEnabled ? "Sound effects are on." : "Sound effects are off.";
  try {
    localStorage.setItem("wordwell.soundEnabled", String(soundEnabled));
  } catch {
    settingsStatus.textContent += " This preference will reset when you leave.";
  }
});

document.querySelectorAll(".launch-game").forEach((button) => {
  button.addEventListener("click", () => {
    activateMainPanel("games", false, false);
    activateGame(button.dataset.openGame);
    document.querySelector("#game-board").scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

nextButton.addEventListener("click", () => {
  const state = gameState[activeGame];
  if (state.complete) {
    state.questions = shuffle(gameModes[activeGame].questions);
    state.index = 0;
    state.score = 0;
    state.answered = false;
    state.complete = false;
  } else if (state.index === state.questions.length - 1) {
    state.complete = true;
  } else {
    state.index += 1;
    state.answered = false;
  }
  renderGame();
});

shuffleButton.addEventListener("click", () => {
  const state = gameState[activeGame];
  state.questions = shuffle(gameModes[activeGame].questions);
  state.index = 0;
  state.score = 0;
  state.answered = false;
  state.complete = false;
  renderGame();
  shuffleButton.classList.remove("shuffle-pulse");
  void shuffleButton.offsetWidth;
  shuffleButton.classList.add("shuffle-pulse");
});

activateGame(activeGame);

const installButton = document.querySelector("#install-app");
const installDialog = document.querySelector("#install-dialog");
const installRequirement = document.querySelector("#install-requirement");
let pendingInstallPrompt;

if (location.protocol === "file:") {
  installRequirement.textContent = "This copy is opened as a local file. To install it, publish Wordwell on a secure HTTPS website first; direct file links cannot install web apps.";
}

installButton.addEventListener("click", async () => {
  if (!pendingInstallPrompt) {
    installDialog.showModal();
    return;
  }

  try {
    await pendingInstallPrompt.prompt();
    const choice = await pendingInstallPrompt.userChoice;
    pendingInstallPrompt = undefined;
    if (choice.outcome === "accepted") {
      installButton.innerHTML = '<span aria-hidden="true">✓</span> Installing';
    }
  } catch (error) {
    console.error("The app installation prompt could not be opened.", error);
    installDialog.showModal();
  }
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  pendingInstallPrompt = event;
  installButton.classList.add("install-ready");
});

window.addEventListener("appinstalled", () => {
  pendingInstallPrompt = undefined;
  installButton.innerHTML = '<span aria-hidden="true">✓</span> Installed';
  installButton.disabled = true;
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./service-worker.js")
    .catch((error) => console.error("Wordwell could not enable offline support.", error));
}