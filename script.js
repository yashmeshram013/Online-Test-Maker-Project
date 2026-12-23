const TESTS_KEY = "online_test_maker_tests_v8";
const ACTIVE_TEST_KEY = "online_test_maker_active_test_v8";
const RESPONSES_KEY = "online_test_maker_responses_v8";
const SUBMISSION_PREFIX = "online_test_maker_submission_v8_";

function createTestId() {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function encodePayload(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodePayload(encoded) {
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function parseResponseCode(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  const clean = trimmed.includes("#resp=")
    ? trimmed.split("#resp=")[1].split("&")[0]
    : trimmed.replace(/^#resp=/, "");
  const decoded = decodePayload(clean);
  if (!decoded || typeof decoded.score !== "number" || typeof decoded.total !== "number") {
    return null;
  }
  return decoded;
}

function getSharedTestFromUrl() {
  const hash = window.location.hash || "";
  if (!hash.startsWith("#test=")) return null;
  try {
    const encoded = hash.slice(6);
    const data = decodePayload(encoded);
    if (!data || !Array.isArray(data.questions)) return null;
    return {
      id: data.id || `shared_${encoded.slice(0, 14)}`,
      title: data.title || "Shared Test",
      questions: data.questions
    };
  } catch {
    return null;
  }
}

function getResponseFromUrl() {
  const hash = window.location.hash || "";
  if (!hash.startsWith("#resp=")) return null;
  try {
    return parseResponseCode(hash);
  } catch {
    return null;
  }
}

function loadTests() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TESTS_KEY) || "[]");
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  const starter = [{ id: createTestId(), title: "Test 1", questions: [] }];
  localStorage.setItem(TESTS_KEY, JSON.stringify(starter));
  return starter;
}

const sharedTest = getSharedTestFromUrl();
const isSharedMode = Boolean(sharedTest);

let tests = loadTests();
let activeTestId = isSharedMode ? sharedTest.id : localStorage.getItem(ACTIVE_TEST_KEY) || tests[0].id;
if (!isSharedMode && !tests.some((t) => t.id === activeTestId)) activeTestId = tests[0].id;

let responses = [];
try {
  responses = JSON.parse(localStorage.getItem(RESPONSES_KEY) || "[]");
  if (!Array.isArray(responses)) responses = [];
} catch {
  responses = [];
}

const el = (id) => document.getElementById(id);
const builderView = el("builder-view");
const testView = el("test-view");
const toggleModeBtn = el("toggle-mode-btn");
const testSelect = el("test-select");
const takeTestSelect = el("take-test-select");
const testSwitcherRow = el("test-switcher-row");
const newTestBtn = el("new-test-btn");
const deleteTestBtn = el("delete-test-btn");
const testTitleInput = el("test-title");
const displayTestTitle = el("display-test-title");
const sharedNote = el("shared-note");
const takerNameInput = el("taker-name");
const formError = el("form-error");
const questionForm = el("question-form");
const questionList = el("question-list");
const questionCount = el("question-count");
const testQuestions = el("test-questions");
const submitTestBtn = el("submit-test-btn");
const printResultBtn = el("print-result-btn");
const retakeTestBtn = el("retake-test-btn");
const testResult = el("test-result");
const printableResult = el("printable-result");
const receiptBox = el("receipt-box");
const receiptLinkInput = el("receipt-link-input");
const copyReceiptBtn = el("copy-receipt-btn");
const receiptStatus = el("receipt-status");
const takerImportInput = el("taker-import-input");
const takerImportBtn = el("taker-import-btn");
const takerImportStatus = el("taker-import-status");
const lockBadge = el("lock-badge");
const shareLinkInput = el("share-link-input");
const generateLinkBtn = el("generate-link-btn");
const copyLinkBtn = el("copy-link-btn");
const shareStatus = el("share-status");
const responseCount = el("response-count");
const allResponseCount = el("all-response-count");
const responsesList = el("responses-list");
const importResponseInput = el("import-response-input");
const importResponseBtn = el("import-response-btn");
const responseStatus = el("response-status");
const clearResponsesBtn = el("clear-responses-btn");

function getCurrentTest() {
  return isSharedMode ? sharedTest : tests.find((t) => t.id === activeTestId) || tests[0];
}

function getSubmissionKey(testId) {
  return `${SUBMISSION_PREFIX}${testId}`;
}

function getSubmission(testId) {
  try {
    return JSON.parse(localStorage.getItem(getSubmissionKey(testId)) || "null");
  } catch {
    return null;
  }
}

function setSubmission(testId, data) {
  const key = getSubmissionKey(testId);
  if (data) localStorage.setItem(key, JSON.stringify(data));
  else localStorage.removeItem(key);
}

function saveTests() {
  if (isSharedMode) return;
  localStorage.setItem(TESTS_KEY, JSON.stringify(tests));
  localStorage.setItem(ACTIVE_TEST_KEY, activeTestId);
}

function saveResponses() {
  localStorage.setItem(RESPONSES_KEY, JSON.stringify(responses));
}

function addResponseUnique(record) {
  if (!record || !record.id || responses.some((r) => r.id === record.id)) return false;
  responses.unshift(record);
  return true;
}

function buildReceiptLink(record) {
  const encoded = encodePayload({
    id: record.id,
    testId: record.testId,
    testTitle: record.testTitle,
    takerName: record.takerName,
    score: record.score,
    total: record.total,
    submittedAt: record.submittedAt,
    source: "link",
    details: record.details
  });
  const baseUrl = window.location.href.split("#")[0];
  return `${baseUrl}#resp=${encoded}`;
}

function buildResponseCard(rec) {
  const card = document.createElement("div");
  card.className = "response-card";

  const meta = document.createElement("div");
  meta.className = "response-meta";
  const origin = rec.source === "link" ? "Shared Link" : "Local";
  meta.textContent = `${rec.takerName || "Anonymous"} — ${rec.score}/${rec.total} (${origin})`;

  const time = document.createElement("span");
  time.className = "muted";
  time.textContent = new Date(rec.submittedAt).toLocaleString();
  meta.appendChild(time);
  card.appendChild(meta);

  if (Array.isArray(rec.details) && rec.details.length) {
    const ul = document.createElement("ul");
    ul.className = "response-answers";
    rec.details.forEach((d, idx) => {
      const li = document.createElement("li");
      li.textContent = `Q${idx + 1}: ${d.chosenLabel ?? "No answer"} (${d.isCorrect ? "Correct" : "Wrong"}, Answer: ${d.correctLabel ?? ""})`;
      ul.appendChild(li);
    });
    card.appendChild(ul);
  }
  return card;
}

function showRevealedResult(record) {
  testResult.textContent = `${record.takerName || "Anonymous"} — Score: ${record.score} / ${record.total}`;
  testResult.classList.remove("hidden");

  printableResult.innerHTML = "";
  printableResult.appendChild(buildResponseCard(record));
  printableResult.classList.remove("hidden");

  printResultBtn.classList.remove("hidden");
}

function setError(msg) {
  formError.textContent = msg || "";
  formError.classList.toggle("hidden", !msg);
}

function renderTestSelectors() {
  const html = tests
    .map((t) => `<option value="${t.id}">${t.title || "Untitled Test"} (${t.questions.length} Q)</option>`)
    .join("");
  testSelect.innerHTML = html;
  testSelect.value = activeTestId;
  takeTestSelect.innerHTML = html;
  takeTestSelect.value = activeTestId;
  deleteTestBtn.disabled = tests.length <= 1;
}

function renderResponses() {
  const current = getCurrentTest();
  const matching = responses.filter((r) => r.testId === current.id);
  responseCount.textContent = String(matching.length);
  allResponseCount.textContent = String(responses.length);
  responsesList.innerHTML = "";

  if (matching.length === 0) {
    responsesList.innerHTML = '<p class="muted">No responses for this test yet.</p>';
    return;
  }

  matching.forEach((rec) => responsesList.appendChild(buildResponseCard(rec)));
}

function applyLockState() {
  const current = getCurrentTest();
  const submission = getSubmission(current.id);
  const locked = Boolean(submission);

  lockBadge.classList.toggle("hidden", !locked);
  submitTestBtn.disabled = locked;
  submitTestBtn.textContent = locked ? "Test Submitted (Locked)" : "Submit Test";
  takerNameInput.disabled = locked;
  retakeTestBtn.classList.toggle("hidden", !locked);

  document.querySelectorAll(".test-item").forEach((item) => item.classList.toggle("locked", locked));
  document.querySelectorAll('#test-questions input[type="radio"]').forEach((r) => (r.disabled = locked));

  if (locked) {
    takerNameInput.value = submission.takerName || "";
    receiptLinkInput.value = buildReceiptLink(submission);
    receiptBox.classList.remove("hidden");

    if (submission.revealed) {
      showRevealedResult(submission);
    } else {
      testResult.classList.add("hidden");
      printableResult.classList.add("hidden");
      printResultBtn.classList.add("hidden");
    }
  } else {
    testResult.textContent = "";
    testResult.classList.add("hidden");
    printableResult.innerHTML = "";
    printableResult.classList.add("hidden");
    printResultBtn.classList.add("hidden");
    receiptBox.classList.add("hidden");
    receiptLinkInput.value = "";
    receiptStatus.textContent = "";
    takerImportInput.value = "";
    takerImportStatus.textContent = "";
  }
}

function renderBuilder() {
  const current = getCurrentTest();
  renderTestSelectors();
  testTitleInput.value = current.title;
  questionCount.textContent = String(current.questions.length);
  questionList.innerHTML = "";

  current.questions.forEach((q, idx) => {
    const li = document.createElement("li");
    li.className = "question-item";
    li.textContent = `${q.text} [${q.options.join(" | ")}] (Answer: ${String.fromCharCode(65 + q.correctIndex)})`;

    const actions = document.createElement("span");
    actions.className = "question-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.textContent = "Edit";
    editBtn.className = "secondary small-btn";
    editBtn.addEventListener("click", () => {
      const nextText = window.prompt("Edit question:", q.text);
      if (nextText === null) return;
      const nextOpts = q.options.map((opt, i) => {
        const val = window.prompt(`Edit Option ${String.fromCharCode(65 + i)}:`, opt);
        return val === null ? opt : val.trim() || opt;
      });
      const nextCorrect = Number(window.prompt("Correct answer (0=A, 1=B, 2=C, 3=D):", String(q.correctIndex)));
      q.text = nextText.trim() || q.text;
      q.options = nextOpts;
      if ([0, 1, 2, 3].includes(nextCorrect)) q.correctIndex = nextCorrect;
      saveTests();
      renderBuilder();
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "Remove";
    removeBtn.className = "danger small-btn";
    removeBtn.addEventListener("click", () => {
      current.questions.splice(idx, 1);
      saveTests();
      renderBuilder();
    });

    actions.append(editBtn, removeBtn);
    li.appendChild(actions);
    questionList.appendChild(li);
  });

  renderResponses();
}

function renderTest() {
  const current = getCurrentTest();
  const submission = getSubmission(current.id);
  setError("");

  displayTestTitle.textContent = current.title || "Take Test";
  sharedNote.classList.toggle("hidden", !isSharedMode);
  testSwitcherRow.classList.toggle("hidden", isSharedMode);
  testQuestions.innerHTML = "";
  if (!submission) takerNameInput.value = "";

  if (current.questions.length === 0) {
    testQuestions.innerHTML = "<p>No questions in this test yet.</p>";
    submitTestBtn.classList.add("hidden");
    printResultBtn.classList.add("hidden");
    retakeTestBtn.classList.add("hidden");
    lockBadge.classList.add("hidden");
    receiptBox.classList.add("hidden");
    return;
  }

  submitTestBtn.classList.remove("hidden");

  current.questions.forEach((q, qIdx) => {
    const wrap = document.createElement("div");
    wrap.className = "test-item";
    wrap.innerHTML = `<p><strong>Q${qIdx + 1}.</strong> ${q.text}</p>`;

    q.options.forEach((opt, oIdx) => {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `q-${qIdx}`;
      radio.value = String(oIdx);
      if (submission?.answers?.[qIdx] === oIdx) radio.checked = true;
      label.append(radio, ` ${String.fromCharCode(65 + oIdx)}. ${opt}`);
      wrap.appendChild(label);
    });
    testQuestions.appendChild(wrap);
  });

  applyLockState();
}

function importDecodedRecord(decoded) {
  const current = getCurrentTest();
  const record = {
    id: decoded.id || `imp_${Date.now().toString(36)}`,
    testId: decoded.testId || current.id,
    testTitle: decoded.testTitle || current.title,
    takerName: decoded.takerName || "Anonymous",
    score: decoded.score,
    total: decoded.total,
    submittedAt: decoded.submittedAt || new Date().toISOString(),
    source: "link",
    details: Array.isArray(decoded.details) ? decoded.details : [],
    revealed: true
  };
  const added = addResponseUnique(record);
  saveResponses();
  if (!isSharedMode && tests.some((t) => t.id === record.testId)) {
    activeTestId = record.testId;
    saveTests();
  }
  return { record, added };
}

newTestBtn.addEventListener("click", () => {
  const created = { id: createTestId(), title: `Test ${tests.length + 1}`, questions: [] };
  tests.push(created);
  activeTestId = created.id;
  saveTests();
  renderBuilder();
});

deleteTestBtn.addEventListener("click", () => {
  if (tests.length <= 1) return;
  const target = getCurrentTest();
  tests = tests.filter((t) => t.id !== target.id);
  activeTestId = tests[0].id;
  localStorage.removeItem(getSubmissionKey(target.id));
  saveTests();
  renderBuilder();
});

testSelect.addEventListener("change", () => {
  activeTestId = testSelect.value;
  saveTests();
  renderBuilder();
});

takeTestSelect.addEventListener("change", () => {
  if (isSharedMode) return;
  activeTestId = takeTestSelect.value;
  saveTests();
  renderTest();
});

testTitleInput.addEventListener("input", () => {
  if (isSharedMode) return;
  getCurrentTest().title = testTitleInput.value.trim() || "Untitled Test";
  saveTests();
  renderTestSelectors();
});

questionForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (isSharedMode) return;
  const current = getCurrentTest();
  const text = el("question-text").value.trim();
  const options = [0, 1, 2, 3].map((i) => el(`opt-${i}`).value.trim());
  const correctIndex = Number(el("correct-index").value);
  if (!text || options.some((o) => !o)) return;

  current.questions.push({ text, options, correctIndex });
  saveTests();
  renderBuilder();
  const savedTitle = current.title;
  questionForm.reset();
  testTitleInput.value = savedTitle;
});

generateLinkBtn.addEventListener("click", () => {
  const current = getCurrentTest();
  if (!current.questions.length) {
    shareStatus.textContent = "Add at least one question before generating a link.";
    return;
  }
  const encoded = encodePayload({ id: current.id, title: current.title, questions: current.questions });
  shareLinkInput.value = `${window.location.href.split("#")[0]}#test=${encoded}`;
  shareStatus.textContent = "Share link generated.";
});

async function copyText(input, statusEl) {
  if (!input.value) return;
  try {
    await navigator.clipboard.writeText(input.value);
  } catch {
    input.select();
    document.execCommand("copy");
  }
  statusEl.textContent = "Copied to clipboard!";
}

copyLinkBtn.addEventListener("click", () => copyText(shareLinkInput, shareStatus));
copyReceiptBtn.addEventListener("click", () => copyText(receiptLinkInput, receiptStatus));

// Test maker import box
importResponseBtn.addEventListener("click", () => {
  const raw = importResponseInput.value.trim();
  if (!raw) return;
  try {
    const decoded = parseResponseCode(raw);
    if (!decoded) {
      responseStatus.textContent = "Invalid response link or code.";
      return;
    }
    const result = importDecodedRecord(decoded);
    renderBuilder();
    importResponseInput.value = "";
    responseStatus.textContent = result.added
      ? `Imported response from ${result.record.takerName}.`
      : "Already imported.";
  } catch {
    responseStatus.textContent = "Could not decode response link.";
  }
});

// Test giver paste-to-save-and-view-result box
takerImportBtn.addEventListener("click", () => {
  const raw = takerImportInput.value.trim();
  if (!raw) {
    takerImportStatus.textContent = "Paste your response link first.";
    return;
  }
  try {
    const decoded = parseResponseCode(raw);
    if (!decoded) {
      takerImportStatus.textContent = "Invalid response link.";
      return;
    }
    const result = importDecodedRecord(decoded);
    const current = getCurrentTest();
    const existing = getSubmission(current.id);
    if (existing) {
      existing.revealed = true;
      setSubmission(current.id, existing);
    }
    showRevealedResult(result.record);
    takerImportStatus.textContent = "Saved to responses! Your result is shown below.";
    if (!isSharedMode) renderResponses();
  } catch {
    takerImportStatus.textContent = "Could not decode response link.";
  }
});

clearResponsesBtn.addEventListener("click", () => {
  const current = getCurrentTest();
  responses = responses.filter((r) => r.testId !== current.id);
  saveResponses();
  renderResponses();
  responseStatus.textContent = `Cleared responses for "${current.title}".`;
});

toggleModeBtn.addEventListener("click", () => {
  if (isSharedMode) return;
  const showTest = !builderView.classList.contains("hidden");
  builderView.classList.toggle("hidden", showTest);
  testView.classList.toggle("hidden", !showTest);
  toggleModeBtn.textContent = showTest ? "Switch to Builder" : "Switch to Take Test";
  if (showTest) renderTest();
  else renderBuilder();
});

printResultBtn.addEventListener("click", () => window.print());

submitTestBtn.addEventListener("click", () => {
  const current = getCurrentTest();
  if (getSubmission(current.id)) return;
  const takerName = takerNameInput.value.trim();
  if (!takerName) {
    setError("Please enter the test giver's name.");
    takerNameInput.focus();
    return;
  }
  setError("");

  let score = 0;
  const details = current.questions.map((q, qIdx) => {
    const selected = document.querySelector(`input[name="q-${qIdx}"]:checked`);
    const chosen = selected ? Number(selected.value) : null;
    const isCorrect = chosen === q.correctIndex;
    if (isCorrect) score += 1;
    return {
      chosen,
      chosenLabel: chosen === null ? null : `${String.fromCharCode(65 + chosen)}. ${q.options[chosen]}`,
      correctLabel: `${String.fromCharCode(65 + q.correctIndex)}. ${q.options[q.correctIndex]}`,
      isCorrect
    };
  });

  const record = {
    id: `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    testId: current.id,
    testTitle: current.title,
    takerName,
    score,
    total: current.questions.length,
    answers: details.map((d) => d.chosen),
    details,
    submittedAt: new Date().toISOString(),
    source: isSharedMode ? "link" : "local",
    revealed: false
  };

  setSubmission(current.id, record);
  applyLockState();
});

retakeTestBtn.addEventListener("click", () => {
  const current = getCurrentTest();
  setSubmission(current.id, null);
  renderTest();
  if (!isSharedMode) renderBuilder();
});

const urlResponse = getResponseFromUrl();
if (urlResponse) {
  const result = importDecodedRecord(urlResponse);
  responseStatus.textContent = result.added
    ? `Auto-imported response from ${result.record.takerName}.`
    : `Showing saved response from ${result.record.takerName}.`;
  history.replaceState(null, "", window.location.href.split("#")[0]);
}

if (isSharedMode) {
  builderView.classList.add("hidden");
  testView.classList.remove("hidden");
  toggleModeBtn.classList.add("hidden");
  renderTest();
} else {
  renderBuilder();
}