/* main script for interactions across pages */

/* ---------- Utilities ---------- */
function formatTime(seconds) {
  let mm = Math.floor(seconds / 60).toString().padStart(2, "0");
  let ss = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

function simpleGradeReport(text) {
  // Very simple heuristics for frontend-only grading.
  if (!text || text.trim().length === 0) return { grade: "F", note: "No answer provided." };

  const words = text.trim().split(/\s+/);
  const total = words.length;
  const unique = new Set(words.map(w => w.toLowerCase().replace(/[^\w]/g,""))).size;
  const avgLen = words.reduce((s,w)=>s+w.length,0)/total;

  // scores (0-100)
  const variety = Math.min(100, Math.round((unique/total)*150)); // reward unique words
  const lengthScore = Math.min(100, Math.round(Math.min(total, 300) / 3)); // longer answers score higher up to a point
  const avgLenScore = Math.min(100, Math.round(avgLen * 10)); // word length proxy for vocabulary complexity

  // weighted composite
  const composite = Math.round((variety*0.4 + lengthScore*0.3 + avgLenScore*0.3));

  // map to letter
  let grade;
  if (composite >= 85) grade = "A";
  else if (composite >= 70) grade = "B";
  else if (composite >= 50) grade = "C";
  else grade = "D";

  let note = `Words: ${total}, Unique: ${unique}, Avg word len: ${avgLen.toFixed(1)}.`;
  return { score: composite, grade, note };
}

/* ---------- Notifications example (index.html) ---------- */
window.addEventListener("load", () => {
  const list = document.getElementById("notificationList");
  if (!list) return;
  const notifications = [
    "📢 Your weekly fluency test is ready — try it now!",
    "📅 Mock interview slots open tomorrow 6 PM.",
    "✉️ New email practice prompt added."
  ];
  notifications.forEach(msg => {
    const li = document.createElement("li");
    li.textContent = msg;
    list.appendChild(li);
  });
});

/* ---------------- Mock Interview ---------------- */
if (document.getElementById("miStartBtn")) {
  // elements
  const miQuestions = [
    "Tell me about yourself.",
    "Describe a challenging situation and how you handled it.",
    "What are your strengths and weaknesses?",
    "Explain a project you are proud of.",
    "Where do you see yourself in five years?",
    "Describe a time you worked in a team.",
    "Why should we hire you?"
  ];

  let miState = {
    questions: [],
    current: 0,
    timePerQ: 90,
    timerId: null,
    remaining: 0,
    recordings: [], // store blobs (if used)
    answers: []
  };

  const miStartBtn = document.getElementById("miStartBtn");
  const miPanel = document.getElementById("miPanel");
  const miQuestionText = document.getElementById("miQuestionText");
  const miQuestionHeading = document.getElementById("miQuestionHeading");
  const miTimer = document.getElementById("miTimer");
  const miAnswerText = document.getElementById("miAnswerText");
  const miNextBtn = document.getElementById("miNextBtn");
  const miSubmitBtn = document.getElementById("miSubmitBtn");
  const miRecordBtn = document.getElementById("miRecordBtn");
  const miRecStatus = document.getElementById("miRecStatus");
  const miResults = document.getElementById("miResults");
  const miSummary = document.getElementById("miSummary");

  // audio recording setup using MediaRecorder (fallback to text)
  let mediaRecorder, recordedChunks = [];

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      recordedChunks = [];
      mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recordedChunks.push(e.data); };
      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: "audio/webm" });
        miState.recordings.push(blob);
      };
      mediaRecorder.start();
      miRecStatus.textContent = "Recording...";
      miRecordBtn.textContent = "Stop Recording";
    } catch (err) {
      miRecStatus.textContent = "Audio access denied or not supported.";
    }
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
    miRecStatus.textContent = "Saved recording (if any).";
    miRecordBtn.textContent = "Start Recording";
  }

  miRecordBtn.addEventListener("click", () => {
    if (!mediaRecorder || mediaRecorder.state === "inactive") startRecording();
    else stopRecording();
  });

  function renderMiQuestion() {
    const q = miState.questions[miState.current];
    miQuestionHeading.textContent = `Question ${miState.current + 1} of ${miState.questions.length}`;
    miQuestionText.textContent = q;
    miAnswerText.value = "";
    miState.remaining = miState.timePerQ;
    miTimer.textContent = formatTime(miState.remaining);
    // clear any previous timer
    if (miState.timerId) clearInterval(miState.timerId);
    miState.timerId = setInterval(() => {
      miState.remaining -= 1;
      miTimer.textContent = formatTime(miState.remaining);
      if (miState.remaining <= 0) {
        clearInterval(miState.timerId);
        // auto-advance
        miNextBtn.click();
      }
    }, 1000);
  }

  miStartBtn.addEventListener("click", () => {
    const count = parseInt(document.getElementById("miCount").value, 10);
    miState.timePerQ = parseInt(document.getElementById("miTime").value, 10) || 90;
    // pick random questions
    const shuffled = miQuestions.slice().sort(() => 0.5 - Math.random());
    miState.questions = shuffled.slice(0, count);
    miState.current = 0;
    miState.answers = [];
    miState.recordings = [];
    miPanel.style.display = "block";
    miResults.style.display = "none";
    renderMiQuestion();
  });

  miNextBtn.addEventListener("click", () => {
    // save answer for current question
    const answer = miAnswerText.value || "(no typed answer)";
    miState.answers[miState.current] = { text: answer };
    // stop any recording automatically
    if (mediaRecorder && mediaRecorder.state !== "inactive") stopRecording();

    if (miState.current < miState.questions.length - 1) {
      miState.current += 1;
      renderMiQuestion();
    } else {
      // last question reached
      clearInterval(miState.timerId);
      alert("This was the last question — click Submit Interview to finish.");
    }
  });

  miSubmitBtn.addEventListener("click", () => {
    clearInterval(miState.timerId);
    // ensure last typed answer saved
    miState.answers[miState.current] = { text: miAnswerText.value || "(no typed answer)" };

    // create summary with simple grading
    miSummary.innerHTML = "";
    miState.answers.forEach((ans, idx) => {
      const r = simpleGradeReport(ans.text);
      const div = document.createElement("div");
      div.innerHTML = `<h4>Q${idx+1}: ${miState.questions[idx]}</h4>
                       <p><strong>Answer (typed):</strong> ${ans.text}</p>
                       <p><strong>Grade:</strong> ${r.grade} (${r.score || 0}) — ${r.note}</p>
                       <hr/>`;
      miSummary.appendChild(div);
    });

    // TODO: send recordings and typed answers to your backend/AI for advanced scoring/transcription
    miPanel.style.display = "none";
    miResults.style.display = "block";
  });
}

/* ---------------- Email Practice ---------------- */
if (document.getElementById("emailBody")) {
  window.previewEmail = function() {
    const to = document.getElementById("emailTo").value || "(no recipient)";
    const subject = document.getElementById("emailSubject").value || "(no subject)";
    const body = document.getElementById("emailBody").value || "";

    // Frontend-only 'improvement' placeholder:
    // In production call your AI improvement API here.
    const improved = body.trim() === "" ? "(no content)" : body
      .replace(/\bi\b/g, "I") // tiny improvement
      .replace(/\s{2,}/g, " ")
      .replace(/\.([A-Za-z])/g, ". $1");

    const report = simpleGradeReport(improved);

    document.getElementById("previewTo").innerText = to;
    document.getElementById("previewSubject").innerText = subject;
    document.getElementById("previewBody").value = improved;
    document.getElementById("emailGrade").innerText = `Grade: ${report.grade} (${report.score || 0}). Notes: ${report.note}`;

    document.getElementById("emailPreview").style.display = "block";

    // TODO: call backend API to actually rewrite with advanced vocabulary and tone options
  };
}

/* ---------------- Fluency Test ---------------- */
if (document.getElementById("testStartBtn")) {
  const prompts = [
    "Describe your last holiday and what you enjoyed.",
    "Talk about a book or movie that influenced you.",
    "Explain a process you know well (cooking, coding, etc.).",
    "Tell about a memorable success or failure.",
    "Describe your ideal job and why."
  ];

  let testState = { items: [], current: 0, answers: [] , timerId: null, remaining: 120 };

  const testStartBtn = document.getElementById("testStartBtn");
  const testPanel = document.getElementById("testPanel");
  const testPromptText = document.getElementById("testPromptText");
  const testPromptHeading = document.getElementById("testPromptHeading");
  const testTimer = document.getElementById("testTimer");
  const testAnswer = document.getElementById("testAnswer");
  const testNextBtn = document.getElementById("testNextBtn");
  const testFinishBtn = document.getElementById("testFinishBtn");
  const testResult = document.getElementById("testResult");
  const testReport = document.getElementById("testReport");

  function renderPrompt() {
    testPromptHeading.textContent = `Prompt ${testState.current + 1} of ${testState.items.length}`;
    testPromptText.textContent = testState.items[testState.current];
    testAnswer.value = "";
    // timer per prompt, here fixed 120s
    testState.remaining = 120;
    testTimer.textContent = formatTime(testState.remaining);
    if (testState.timerId) clearInterval(testState.timerId);
    testState.timerId = setInterval(() => {
      testState.remaining -= 1;
      testTimer.textContent = formatTime(testState.remaining);
      if (testState.remaining <= 0) {
        clearInterval(testState.timerId);
        testNextBtn.click();
      }
    }, 1000);
  }

  testStartBtn.addEventListener("click", () => {
    const count = parseInt(document.getElementById("testLength").value, 10);
    const shuffled = prompts.slice().sort(() => 0.5 - Math.random());
    testState.items = shuffled.slice(0, count);
    testState.current = 0;
    testState.answers = [];
    testPanel.style.display = "block";
    testResult.style.display = "none";
    renderPrompt();
  });

  testNextBtn.addEventListener("click", () => {
    testState.answers[testState.current] = testAnswer.value || "";
    if (testState.current < testState.items.length - 1) {
      testState.current += 1;
      renderPrompt();
    } else {
      alert("Last prompt reached — click Finish Test to get results.");
    }
  });

  testFinishBtn.addEventListener("click", () => {
    clearInterval(testState.timerId);
    // ensure current answer saved
    testState.answers[testState.current] = testAnswer.value || "";
    // aggregate scoring
    let totalScore = 0;
    const per = [];
    testState.answers.forEach((ans, i) => {
      const r = simpleGradeReport(ans);
      per.push({ prompt: testState.items[i], grade: r.grade, score: r.score || 0, note: r.note });
      totalScore += (r.score || 0);
    });
    const avg = Math.round(totalScore / per.length) || 0;
    // map to level
    let level;
    if (avg >= 85) level = "Advanced";
    else if (avg >= 70) level = "Upper-Intermediate";
    else if (avg >= 50) level = "Intermediate";
    else level = "Beginner";

    // render report
    testReport.innerHTML = `<p><strong>Average score:</strong> ${avg} — <strong>Level:</strong> ${level}</p>`;
    per.forEach(p => {
      const d = document.createElement("div");
      d.innerHTML = `<h4>${p.prompt}</h4>
                     <p>Grade: ${p.grade} (${p.score}) — ${p.note}</p>`;
      testReport.appendChild(d);
    });

    testPanel.style.display = "none";
    testResult.style.display = "block";

    // TODO: send answers to backend for deeper NLP scoring (pronunciation, grammar, fluency)
  });
}
