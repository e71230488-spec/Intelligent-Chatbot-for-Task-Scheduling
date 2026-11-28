/* IntelliMate AI — Browser Standalone & Remote Backend Runtime
   Enables full web execution on GitHub Pages (static hosting) via localStorage,
   smart client-side NLP task scheduling + RAG-Lite, optional BYO OpenAI-compatible
   API key, or optional connection to a live FastAPI backend URL. */

(() => {
  const STORAGE_KEYS = {
    USERS: "intellimate_web_users_v1",
    DATA_PREFIX: "intellimate_web_data_v1_",
    BACKEND_URL: "intellimate_backend_url_v1",
    LLM_CONFIG: "intellimate_browser_llm_v1",
    TOKEN: "intellimate_token",
  };

  function isStaticHost() {
    if (window.INTELLIMATE_STATIC === true) return true;
    const host = window.location.hostname || "";
    const proto = window.location.protocol || "";
    return host.endsWith(".github.io") || proto === "file:";
  }

  function getBackendUrl() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("api");
    if (fromQuery) {
      const cleaned = fromQuery.trim().replace(/\/+$/, "");
      localStorage.setItem(STORAGE_KEYS.BACKEND_URL, cleaned);
      return cleaned;
    }
    return (localStorage.getItem(STORAGE_KEYS.BACKEND_URL) || "").trim().replace(/\/+$/, "");
  }

  function getLlmConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LLM_CONFIG);
      return raw ? JSON.parse(raw) : { baseUrl: "https://api.openai.com/v1", apiKey: "", model: "gpt-4o-mini" };
    } catch {
      return { baseUrl: "https://api.openai.com/v1", apiKey: "", model: "gpt-4o-mini" };
    }
  }

  function saveConnectionSettings({ backendUrl, llmBaseUrl, llmApiKey, llmModel }) {
    const cleanBackend = (backendUrl || "").trim().replace(/\/+$/, "");
    if (cleanBackend) localStorage.setItem(STORAGE_KEYS.BACKEND_URL, cleanBackend);
    else localStorage.removeItem(STORAGE_KEYS.BACKEND_URL);

    const cfg = {
      baseUrl: (llmBaseUrl || "https://api.openai.com/v1").trim().replace(/\/+$/, ""),
      apiKey: (llmApiKey || "").trim(),
      model: (llmModel || "gpt-4o-mini").trim() || "gpt-4o-mini",
    };
    localStorage.setItem(STORAGE_KEYS.LLM_CONFIG, JSON.stringify(cfg));
  }

  function isStandaloneMode() {
    return isStaticHost() && !getBackendUrl();
  }

  function getLoginUrl() {
    return isStaticHost() ? "./login.html" : "/login";
  }

  function getHomeUrl() {
    return isStaticHost() ? "./index.html" : "/";
  }

  function getModeInfo() {
    const backendUrl = getBackendUrl();
    const llm = getLlmConfig();
    if (backendUrl) {
      return {
        mode: "remote_backend",
        label: `Connected to Backend (${backendUrl})`,
        backendUrl,
        hasBrowserLlm: Boolean(llm.apiKey),
      };
    }
    if (isStaticHost()) {
      return {
        mode: "standalone",
        label: llm.apiKey
          ? `Live Web Mode · Browser AI (${llm.model})`
          : "Live Web Mode · Built-in Smart Engine (Local Storage)",
        backendUrl: "",
        hasBrowserLlm: Boolean(llm.apiKey),
      };
    }
    return {
      mode: "local_server",
      label: "FastAPI Local Server",
      backendUrl: "",
      hasBrowserLlm: false,
    };
  }

  // ---------------------------------------------------------------------------
  // LocalStorage User & Workspace Data Store
  // ---------------------------------------------------------------------------
  function nowIso() {
    return new Date().toISOString();
  }

  function futureIso(hoursFromNow) {
    return new Date(Date.now() + hoursFromNow * 3600 * 1000).toISOString();
  }

  function pastIso(hoursAgo) {
    return new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
  }

  function loadUsers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.USERS);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    const defaultUsers = [
      {
        id: 1,
        username: "demo",
        email: "demo@intellimate.ai",
        full_name: "Demo Scholar",
        password: "demo123",
        created_at: nowIso(),
      },
    ];
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(defaultUsers));
    return defaultUsers;
  }

  function saveUsers(users) {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }

  function createSeedWorkspace() {
    const sampleDocText = [
      "Operating Systems & Smart Scheduling Revision Notes",
      "",
      "1. CPU Scheduling Algorithms:",
      "- First-Come, First-Served (FCFS): Non-preemptive, simple queue, can suffer from the convoy effect.",
      "- Shortest Job Next (SJN/SJF): Optimal average waiting time for non-preemptive scheduling, requires burst prediction.",
      "- Round Robin (RR): Preemptive time-quantum scheduling ideal for interactive time-sharing systems.",
      "- Priority Scheduling: Executes highest-priority ready task first; aging prevents starvation.",
      "",
      "2. Deadlock Prevention & Banker's Algorithm:",
      "- Four Coffman conditions: Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait.",
      "- Breaking any one condition prevents deadlocks; Banker's algorithm checks safe states dynamically.",
      "",
      "3. Active Recall Study Tips:",
      "- Break study sessions into 25-minute Pomodoro blocks with 5-minute breaks.",
      "- Test yourself with short practice quizzes instead of passive re-reading.",
    ].join("\n");

    const docChunks = chunkText(sampleDocText);

    return {
      nextIds: { task: 5, conv: 2, msg: 3, doc: 2 },
      tasks: [
        {
          id: 1,
          title: "Review OS Scheduling & Deadlock Notes",
          description: "Focus on Round Robin time quantum and Coffman deadlock conditions.",
          priority: "high",
          status: "pending",
          due_date: futureIso(2),
          created_at: pastIso(6),
          updated_at: pastIso(6),
        },
        {
          id: 2,
          title: "Submit AI Chatbot Research Abstract",
          description: "Finalize methodology diagram and evaluation metrics.",
          priority: "high",
          status: "pending",
          due_date: futureIso(26),
          created_at: pastIso(12),
          updated_at: pastIso(12),
        },
        {
          id: 3,
          title: "Practice 5 Active-Recall Quiz Questions",
          description: "Use Study Notes RAG mode to test understanding.",
          priority: "medium",
          status: "pending",
          due_date: futureIso(5),
          created_at: pastIso(4),
          updated_at: pastIso(4),
        },
        {
          id: 4,
          title: "Organize Weekly Study Calendar",
          description: "Block morning focus hours for deep work.",
          priority: "low",
          status: "completed",
          due_date: pastIso(3),
          created_at: pastIso(24),
          updated_at: pastIso(2),
        },
      ],
      conversations: [
        {
          id: 1,
          title: "Welcome to IntelliMate Live Web",
          summary: "Overview of task scheduling, alarms, and study notes.",
          created_at: pastIso(1),
          updated_at: pastIso(1),
        },
      ],
      messagesByConv: {
        "1": [
          {
            id: 1,
            conversation_id: 1,
            role: "user",
            content: "Give me my daily briefing",
            intent: "task_query",
            confidence: 0.96,
            created_at: pastIso(1),
          },
          {
            id: 2,
            conversation_id: 1,
            role: "assistant",
            content:
              "Welcome to **IntelliMate AI (Live Web)**!\n\nYou can:\n- Ask me to **create tasks** naturally (e.g. *\"Remind me to revise Chapter 4 tomorrow at 5pm high priority\"*)\n- Open **Work Scheduler**, **Calendar**, or **Reminders** to manage due-time alarms\n- Upload `.txt`, `.md`, `.csv`, `.json`, or `.html` notes in **Study Notes** for instant bullet-point guides & quizzes\n- Optionally add an **OpenAI / Groq API key** or **FastAPI Backend URL** in **Settings** for live LLM streaming.",
            intent: "task_query",
            confidence: 0.96,
            created_at: pastIso(1),
          },
        ],
      },
      documents: [
        {
          id: 1,
          filename: "OS_Scheduling_Quick_Notes.md",
          file_type: "md",
          chunk_count: docChunks.length,
          chunks: docChunks,
          extracted_text: sampleDocText,
          summary: buildStudyPoints("OS_Scheduling_Quick_Notes.md", sampleDocText),
          created_at: pastIso(2),
        },
      ],
    };
  }

  function getUserIdFromToken(token) {
    if (!token || !token.startsWith("web_token_")) return null;
    const id = parseInt(token.replace("web_token_", ""), 10);
    return Number.isFinite(id) ? id : null;
  }

  function getCurrentUser(headers) {
    const authHeader = headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim() || localStorage.getItem(STORAGE_KEYS.TOKEN) || "";
    const uid = getUserIdFromToken(token);
    if (!uid) return null;
    const users = loadUsers();
    return users.find((u) => u.id === uid) || null;
  }

  function loadWorkspace(userId) {
    const key = `${STORAGE_KEYS.DATA_PREFIX}${userId}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    const seeded = createSeedWorkspace();
    localStorage.setItem(key, JSON.stringify(seeded));
    return seeded;
  }

  function saveWorkspace(userId, data) {
    localStorage.setItem(`${STORAGE_KEYS.DATA_PREFIX}${userId}`, JSON.stringify(data));
  }

  function resetDemoData() {
    const user = getCurrentUser(new Headers());
    const uid = user ? user.id : 1;
    const seeded = createSeedWorkspace();
    saveWorkspace(uid, seeded);
    return seeded;
  }

  // ---------------------------------------------------------------------------
  // Client-side RAG-Lite: Chunking, Study Points, Cosine Similarity
  // ---------------------------------------------------------------------------
  function chunkText(text, chunkSize = 550, overlap = 100) {
    const clean = String(text || "").replace(/\r\n/g, "\n").trim();
    if (!clean) return [];
    const chunks = [];
    let start = 0;
    while (start < clean.length) {
      const end = Math.min(clean.length, start + chunkSize);
      chunks.push(clean.slice(start, end).trim());
      if (end >= clean.length) break;
      start = Math.max(0, end - overlap);
    }
    return chunks.filter(Boolean);
  }

  function tokenize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2);
  }

  function cosineSim(tokensA, tokensB) {
    if (!tokensA.length || !tokensB.length) return 0;
    const freqA = new Map();
    const freqB = new Map();
    tokensA.forEach((t) => freqA.set(t, (freqA.get(t) || 0) + 1));
    tokensB.forEach((t) => freqB.set(t, (freqB.get(t) || 0) + 1));
    let dot = 0;
    let magA = 0;
    let magB = 0;
    freqA.forEach((v, k) => {
      magA += v * v;
      if (freqB.has(k)) dot += v * freqB.get(k);
    });
    freqB.forEach((v) => {
      magB += v * v;
    });
    if (!magA || !magB) return 0;
    return dot / (Math.sqrt(magA) * Math.sqrt(magB));
  }

  function retrieveTopChunks(query, documents, selectedIds, topK = 3) {
    const pool = [];
    const targetDocs = selectedIds && selectedIds.length
      ? documents.filter((d) => selectedIds.includes(d.id))
      : documents;

    targetDocs.forEach((doc) => {
      const chunks = doc.chunks || chunkText(doc.extracted_text);
      chunks.forEach((chunk, idx) => {
        pool.push({ doc, chunk, idx });
      });
    });

    const qTokens = tokenize(query);
    return pool
      .map((item) => ({
        ...item,
        score: cosineSim(qTokens, tokenize(item.chunk)),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  function buildStudyPoints(filename, text) {
    const lines = String(text || "")
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 8);

    const keyPoints = [];
    for (const line of lines) {
      const clean = line.replace(/^[-*#\d.)\s]+/, "").trim();
      if (clean.length > 12 && !keyPoints.includes(clean)) {
        keyPoints.push(clean);
      }
      if (keyPoints.length >= 8) break;
    }

    if (!keyPoints.length) {
      return `### Simplified Study Guide: \`${filename}\`\n\n- Uploaded successfully. Ask a question or switch to **Quiz** mode to study this file.`;
    }

    return [
      `### Simplified Study Guide: \`${filename}\``,
      "",
      "#### Key Revision Points",
      ...keyPoints.map((pt) => `- ${pt}`),
      "",
      "#### Quick Action",
      "- Switch to **Quiz** mode or ask *" + `Quiz me on ${filename}` + "* for active recall practice.",
    ].join("\n");
  }

  function extractTextFromFile(file, rawText) {
    const ext = (file.name.split(".").pop() || "txt").toLowerCase();
    if (ext === "html" || ext === "htm") {
      const doc = new DOMParser().parseFromString(rawText, "text/html");
      return (doc.body && doc.body.textContent) ? doc.body.textContent.trim() : rawText;
    }
    if (ext === "json") {
      try {
        const parsed = JSON.parse(rawText);
        return JSON.stringify(parsed, null, 2);
      } catch {
        return rawText;
      }
    }
    return rawText;
  }

  // ---------------------------------------------------------------------------
  // Client-side Intent Classifier & Natural-Language Task Parser
  // ---------------------------------------------------------------------------
  function classifyIntent(text) {
    const lower = text.toLowerCase().trim();
    if (/^(hi|hello|hey|good morning|good evening|greetings)\b/.test(lower) && lower.length < 40) {
      return { intent: "greeting", confidence: 0.94 };
    }
    if (/\b(remind me|add task|create task|schedule|todo|to-do|set an alarm|deadline|due )\b/.test(lower)) {
      return { intent: "task_create", confidence: 0.91 };
    }
    if (/\b(briefing|my tasks|pending tasks|overdue|what do i have|today'?s schedule|show tasks)\b/.test(lower)) {
      return { intent: "task_query", confidence: 0.92 };
    }
    if (/\b(quiz|flashcard|test me|practice questions|study guide|explain my notes|summarize)\b/.test(lower)) {
      return { intent: "study_quiz", confidence: 0.89 };
    }
    if (/\b(python|javascript|fastapi|sql|code|debug|algorithm|function|error|bug|html|css)\b/.test(lower)) {
      return { intent: "code_help", confidence: 0.86 };
    }
    return { intent: "general_qa", confidence: 0.78 };
  }

  function parseNaturalTask(text, localTimeIso) {
    let title = text
      .replace(/^(please\s+)?(remind me to|add a? task( to)?|create a? task( to)?|schedule( a)?|set an alarm( to| for)?)\s*/i, "")
      .trim();

    let priority = "medium";
    if (/\b(high priority|urgent|asap|important|critical)\b/i.test(text)) priority = "high";
    else if (/\b(low priority|whenever|optional|minor)\b/i.test(text)) priority = "low";

    const baseDate = localTimeIso ? new Date(localTimeIso) : new Date();
    const due = new Date(baseDate.getTime());
    let hasDateOrTime = false;

    if (/\btomorrow\b/i.test(text)) {
      due.setDate(due.getDate() + 1);
      hasDateOrTime = true;
    } else if (/\btoday\b/i.test(text)) {
      hasDateOrTime = true;
    }

    const inHours = text.match(/\bin\s+(\d+)\s+hours?\b/i);
    const inMins = text.match(/\bin\s+(\d+)\s+min(?:ute)?s?\b/i);
    if (inHours) {
      due.setTime(baseDate.getTime() + parseInt(inHours[1], 10) * 3600 * 1000);
      hasDateOrTime = true;
    } else if (inMins) {
      due.setTime(baseDate.getTime() + parseInt(inMins[1], 10) * 60 * 1000);
      hasDateOrTime = true;
    } else {
      const timeMatch = text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
      if (timeMatch && (/\bat\b/i.test(text) || timeMatch[3] || timeMatch[2])) {
        let hr = parseInt(timeMatch[1], 10);
        const min = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
        const mer = (timeMatch[3] || "").toLowerCase();
        if (mer === "pm" && hr < 12) hr += 12;
        if (mer === "am" && hr === 12) hr = 0;
        if (hr >= 0 && hr <= 23 && min >= 0 && min <= 59) {
          due.setHours(hr, min, 0, 0);
          hasDateOrTime = true;
        }
      } else if (hasDateOrTime) {
        due.setHours(18, 0, 0, 0);
      }
    }

    title = title
      .replace(/\b(high|medium|low)\s+priority\b/gi, "")
      .replace(/\b(today|tomorrow)\b/gi, "")
      .replace(/\bin\s+\d+\s+(hours?|min(?:ute)?s?)\b/gi, "")
      .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(am|pm)?\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, "")
      .trim();

    if (!title) title = text.slice(0, 80);

    return {
      title,
      priority,
      due_date: hasDateOrTime ? due.toISOString() : null,
    };
  }

  function buildTaskBriefing(tasks) {
    const now = Date.now();
    const pending = tasks.filter((t) => t.status !== "completed");
    const completed = tasks.filter((t) => t.status === "completed");
    const overdue = pending.filter((t) => t.due_date && new Date(t.due_date).getTime() < now);
    const highPriority = pending.filter((t) => t.priority === "high");

    const lines = [
      "### Daily Productivity Briefing",
      "",
      `- **Pending Tasks:** ${pending.length}`,
      `- **High Priority:** ${highPriority.length}`,
      `- **Overdue:** ${overdue.length}`,
      `- **Completed:** ${completed.length}`,
      "",
    ];

    if (pending.length === 0) {
      lines.push("You have no pending tasks right now! Ask me to schedule a new task anytime.");
    } else {
      lines.push("#### Top Priority & Upcoming Tasks");
      pending
        .slice()
        .sort((a, b) => {
          const score = { high: 0, medium: 1, low: 2 };
          return (score[a.priority] ?? 1) - (score[b.priority] ?? 1);
        })
        .slice(0, 6)
        .forEach((t) => {
          const dueTxt = t.due_date ? ` · Due ${new Date(t.due_date).toLocaleString()}` : "";
          lines.push(`- **[${t.priority.toUpperCase()}]** ${t.title}${dueTxt}`);
        });
    }

    return {
      summary_text: lines.join("\n"),
      pending_count: pending.length,
      completed_count: completed.length,
      overdue_count: overdue.length,
      high_priority_count: highPriority.length,
    };
  }

  function generateQuizFromChunks(chunks, topicText) {
    const combined = chunks.map((c) => c.chunk).join("\n");
    const sentences = combined
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.replace(/^[-*#\d.)\s]+/, "").trim())
      .filter((s) => s.length > 25);

    if (!sentences.length) {
      return [
        "### Active Recall Quiz",
        "",
        "1. Define the core concept you are studying in your own words.",
        "2. What is one real-world use case and one trade-off of this topic?",
        "3. Upload a `.txt` or `.md` note in **Study Notes** so I can generate document-specific questions!",
      ].join("\n");
    }

    const picked = sentences.slice(0, 5);
    const lines = [`### Active Recall Practice Quiz (${chunks[0]?.doc?.filename || topicText})`, ""];
    picked.forEach((sent, idx) => {
      const words = sent.split(/\s+/);
      const keyword = words.find((w) => w.length > 5 && /^[A-Za-z-]+$/.test(w)) || words[Math.floor(words.length / 2)] || "concept";
      lines.push(`**Q${idx + 1}.** Explain the significance of **${keyword.replace(/[.,;:!?]/g, "")}** based on your notes.`);
      lines.push(`<details><summary>Check Reference Point</summary>\n\n${sent}\n\n</details>\n`);
    });
    return lines.join("\n");
  }

  function generateSmartFallbackReply({ text, intent, mode, workspace, selectedDocIds, localTime }) {
    let toolCreatedTask = null;
    let ragSources = [];

    if (intent === "task_create") {
      const parsed = parseNaturalTask(text, localTime);
      const id = workspace.nextIds.task++;
      const ts = nowIso();
      const newTask = {
        id,
        title: parsed.title,
        description: "Scheduled via IntelliMate AI Chat",
        priority: parsed.priority,
        status: "pending",
        due_date: parsed.due_date,
        created_at: ts,
        updated_at: ts,
      };
      workspace.tasks.unshift(newTask);
      toolCreatedTask = newTask;
      const dueLabel = newTask.due_date ? new Date(newTask.due_date).toLocaleString() : "No due date set";
      return {
        toolCreatedTask,
        ragSources,
        reply: [
          `Task scheduled!`,
          "",
          `- **Task:** ${newTask.title}`,
          `- **Priority:** ${newTask.priority.toUpperCase()}`,
          `- **Due / Alarm:** ${dueLabel}`,
          "",
          "I've added it to **My Tasks**, **Work Scheduler**, and **Calendar**.",
        ].join("\n"),
      };
    }

    if (intent === "task_query") {
      const briefing = buildTaskBriefing(workspace.tasks);
      return { toolCreatedTask, ragSources, reply: briefing.summary_text };
    }

    const topChunks = retrieveTopChunks(text, workspace.documents, selectedDocIds, 3);
    const hasRelevantDocs = topChunks.length > 0 && (mode === "quiz_mode" || intent === "study_quiz" || topChunks[0].score > 0.08);
    if (hasRelevantDocs) {
      ragSources = Array.from(new Set(topChunks.map((c) => c.doc.filename))).map((filename) => ({ filename }));
    }

    if (mode === "quiz_mode" || intent === "study_quiz") {
      return {
        toolCreatedTask,
        ragSources,
        reply: generateQuizFromChunks(topChunks, "Study Topic"),
      };
    }

    if (hasRelevantDocs) {
      return {
        toolCreatedTask,
        ragSources,
        reply: [
          `### From Your Study Notes (${ragSources.map((s) => `\`${s.filename}\``).join(", ")})`,
          "",
          ...topChunks.map((c, i) => `**Excerpt ${i + 1}:** ${c.chunk}`),
          "",
          "---",
          "*Tip: Add an OpenAI/Groq API key in **Settings** for full generative tutoring on these excerpts.*",
        ].join("\n"),
      };
    }

    if (intent === "greeting") {
      const pendingCount = workspace.tasks.filter((t) => t.status !== "completed").length;
      return {
        toolCreatedTask,
        ragSources,
        reply: `Hello! I'm **IntelliMate AI**. You currently have **${pendingCount} pending task(s)**.\n\nTry asking me:\n- *"Remind me to finish project slides tomorrow at 4pm high priority"*\n- *"Give me my daily briefing"*\n- *"Quiz me on my study notes"*`,
      };
    }

    if (mode === "socratic") {
      return {
        toolCreatedTask,
        ragSources,
        reply: `Let's think through **"${text}"** step by step:\n\n1. What are the core inputs, constraints, or definitions you already know?\n2. If you break this into two smaller sub-problems, which part feels most uncertain?\n\n*(Connect a free Groq/OpenAI API key in **Settings → Live Web & AI Connection** for full multi-turn generative Socratic dialogue!)*`,
      };
    }

    return {
      toolCreatedTask,
      ragSources,
      reply: [
        `I'm running in **Live Web Mode (Built-in Smart Engine)**.`,
        "",
        `Here is what I can do immediately without an API key:`,
        `- **Schedule & Manage Tasks:** Say *"Add task submit lab report tomorrow at 6pm high priority"*`,
        `- **Daily Briefings:** Say *"Show my pending and overdue tasks"*`,
        `- **Study Notes RAG & Quizzes:** Upload a `.txt` or `.md` file in the right drawer and click **Quiz**`,
        "",
        `For open-ended generative AI answers to *"${text}"*, open **Settings → Live Web & AI Connection** and enter your own **OpenAI / Groq API key** (stored locally in your browser) or your **FastAPI Backend URL**.`,
      ].join("\n"),
    };
  }

  // ---------------------------------------------------------------------------
  // SSE Stream Builder
  // ---------------------------------------------------------------------------
  function buildSseStreamResponse({ conversationId, intent, confidence, ragSources, toolCreatedTask, textGenerator }) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (event, payload) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
        };

        try {
          sendEvent("meta", {
            conversation_id: conversationId,
            intent,
            confidence,
            rag_sources: ragSources || [],
          });

          if (toolCreatedTask) {
            sendEvent("tool", { name: "create_task", task: toolCreatedTask });
          }

          const fullText = await textGenerator((token) => {
            sendEvent("token", { text: token });
          });

          sendEvent("done", { full_text: fullText });
        } catch (err) {
          sendEvent("token", { text: `\n\n*(Stream error: ${err.message})*` });
          sendEvent("done", { full_text: `*(Stream error: ${err.message})*` });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
    });
  }

  async function streamBrowserLlm({ llmConfig, messages, systemPrompt, onToken, signal }) {
    const endpoint = `${llmConfig.baseUrl}/chat/completions`;
    const res = await fetch(endpoint, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${llmConfig.apiKey}`,
      },
      body: JSON.stringify({
        model: llmConfig.model || "gpt-4o-mini",
        stream: true,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      }),
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`LLM API ${res.status}: ${errText.slice(0, 160)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let full = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") return full;
        try {
          const parsed = JSON.parse(data);
          const delta = parsed?.choices?.[0]?.delta?.content || "";
          if (delta) {
            full += delta;
            onToken(delta);
          }
        } catch {
          // ignore malformed chunks
        }
      }
    }
    return full;
  }

  // ---------------------------------------------------------------------------
  // Virtual /api/* Router for Browser Standalone Mode
  // ---------------------------------------------------------------------------
  function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  async function handleStandaloneApi(path, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = new Headers(options.headers || {});
    const urlObj = new URL(path, "http://localhost");
    const pathname = urlObj.pathname;

    // Auth endpoints
    if (pathname === "/api/auth/register" && method === "POST") {
      const body = JSON.parse(options.body || "{}");
      const users = loadUsers();
      const username = (body.username || "").trim();
      const email = (body.email || "").trim().toLowerCase();
      if (!username || !email || !(body.password || "").length) {
        return jsonResponse({ detail: "Username, email, and password are required." }, 400);
      }
      if (users.some((u) => u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === email)) {
        return jsonResponse({ detail: "Username or email already registered." }, 400);
      }
      const newUser = {
        id: users.reduce((m, u) => Math.max(m, u.id), 0) + 1,
        username,
        email,
        full_name: body.full_name || null,
        password: body.password,
        created_at: nowIso(),
      };
      users.push(newUser);
      saveUsers(users);
      return jsonResponse(
        { id: newUser.id, username: newUser.username, email: newUser.email, full_name: newUser.full_name, created_at: newUser.created_at },
        201
      );
    }

    if (pathname === "/api/auth/login" && method === "POST") {
      const params = new URLSearchParams(options.body ? options.body.toString() : "");
      const username = (params.get("username") || "").trim();
      const password = params.get("password") || "";
      const users = loadUsers();
      const user = users.find(
        (u) => (u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === username.toLowerCase()) && u.password === password
      );
      if (!user) {
        return jsonResponse({ detail: "Incorrect username or password." }, 401);
      }
      return jsonResponse({ access_token: `web_token_${user.id}`, token_type: "bearer" }, 200);
    }

    const user = getCurrentUser(headers);
    if (!user) {
      return jsonResponse({ detail: "Not authenticated." }, 401);
    }

    const workspace = loadWorkspace(user.id);

    if (pathname === "/api/auth/me" && method === "GET") {
      return jsonResponse({
        id: user.id,
        username: user.username,
        email: user.email,
        full_name: user.full_name,
        created_at: user.created_at,
      });
    }

    // Tasks
    if (pathname === "/api/tasks/briefing" && method === "GET") {
      return jsonResponse(buildTaskBriefing(workspace.tasks));
    }

    if (pathname === "/api/tasks" && method === "GET") {
      let list = workspace.tasks.slice();
      const status = urlObj.searchParams.get("status");
      const priority = urlObj.searchParams.get("priority");
      if (status) list = list.filter((t) => t.status === status);
      if (priority) list = list.filter((t) => t.priority === priority);
      return jsonResponse(list);
    }

    if (pathname === "/api/tasks" && method === "POST") {
      const body = JSON.parse(options.body || "{}");
      const ts = nowIso();
      const task = {
        id: workspace.nextIds.task++,
        title: (body.title || "Untitled Task").trim(),
        description: body.description || null,
        priority: body.priority || "medium",
        status: "pending",
        due_date: body.due_date || null,
        created_at: ts,
        updated_at: ts,
      };
      workspace.tasks.unshift(task);
      saveWorkspace(user.id, workspace);
      return jsonResponse(task, 201);
    }

    const taskMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);
    if (taskMatch) {
      const taskId = parseInt(taskMatch[1], 10);
      const idx = workspace.tasks.findIndex((t) => t.id === taskId);
      if (idx === -1) return jsonResponse({ detail: "Task not found." }, 404);

      if (method === "PATCH") {
        const body = JSON.parse(options.body || "{}");
        const updated = { ...workspace.tasks[idx], ...body, updated_at: nowIso() };
        workspace.tasks[idx] = updated;
        saveWorkspace(user.id, workspace);
        return jsonResponse(updated);
      }

      if (method === "DELETE") {
        workspace.tasks.splice(idx, 1);
        saveWorkspace(user.id, workspace);
        return new Response(null, { status: 204 });
      }
    }

    // Conversations
    if (pathname === "/api/conversations" && method === "GET") {
      const sorted = workspace.conversations
        .slice()
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
      return jsonResponse(sorted);
    }

    const convMsgMatch = pathname.match(/^\/api\/conversations\/(\d+)\/messages$/);
    if (convMsgMatch && method === "GET") {
      const convId = convMsgMatch[1];
      return jsonResponse(workspace.messagesByConv[convId] || []);
    }

    const convMatch = pathname.match(/^\/api\/conversations\/(\d+)$/);
    if (convMatch && method === "DELETE") {
      const convId = parseInt(convMatch[1], 10);
      workspace.conversations = workspace.conversations.filter((c) => c.id !== convId);
      delete workspace.messagesByConv[String(convId)];
      saveWorkspace(user.id, workspace);
      return new Response(null, { status: 204 });
    }

    // Documents
    if (pathname === "/api/documents" && method === "GET") {
      return jsonResponse(
        workspace.documents.map(({ id, filename, file_type, chunk_count, summary, created_at }) => ({
          id,
          filename,
          file_type,
          chunk_count,
          summary,
          created_at,
        }))
      );
    }

    if (pathname === "/api/documents/upload" && method === "POST") {
      const formData = options.body;
      const file = formData && typeof formData.get === "function" ? formData.get("file") : null;
      if (!file) return jsonResponse({ detail: "No file provided." }, 400);

      const ext = (file.name.split(".").pop() || "").toLowerCase();
      const textSupported = ["txt", "md", "csv", "json", "html", "htm", "xml"];
      if (!textSupported.includes(ext)) {
        return jsonResponse(
          {
            detail: `Browser-only Live Web mode supports .txt, .md, .csv, .json, and .html files directly. Connect a FastAPI Backend URL in Settings for .${ext.toUpperCase()} extraction.`,
          },
          400
        );
      }

      const rawText = await file.text();
      const extracted = extractTextFromFile(file, rawText);
      const chunks = chunkText(extracted);
      if (!chunks.length) {
        return jsonResponse({ detail: "Uploaded file appears empty." }, 400);
      }

      const summary = buildStudyPoints(file.name, extracted);
      const doc = {
        id: workspace.nextIds.doc++,
        filename: file.name,
        file_type: ext,
        chunk_count: chunks.length,
        chunks,
        extracted_text: extracted,
        summary,
        created_at: nowIso(),
      };
      workspace.documents.unshift(doc);
      saveWorkspace(user.id, workspace);
      return jsonResponse(doc, 201);
    }

    const docMatch = pathname.match(/^\/api\/documents\/(\d+)$/);
    if (docMatch && method === "DELETE") {
      const docId = parseInt(docMatch[1], 10);
      workspace.documents = workspace.documents.filter((d) => d.id !== docId);
      saveWorkspace(user.id, workspace);
      return new Response(null, { status: 204 });
    }

    // Chat Stream (SSE)
    if (pathname === "/api/chat/stream" && method === "POST") {
      const body = JSON.parse(options.body || "{}");
      const userText = (body.message || "").trim();
      const mode = body.mode || "default";
      const selectedDocIds = Array.isArray(body.document_ids) ? body.document_ids : null;

      let convId = body.conversation_id;
      if (!convId || !workspace.conversations.some((c) => c.id === convId)) {
        convId = workspace.nextIds.conv++;
        workspace.conversations.unshift({
          id: convId,
          title: userText.slice(0, 48) || "New Chat",
          summary: null,
          created_at: nowIso(),
          updated_at: nowIso(),
        });
        workspace.messagesByConv[String(convId)] = [];
      }

      const convKey = String(convId);
      const convMsgs = workspace.messagesByConv[convKey] || [];
      convMsgs.push({
        id: workspace.nextIds.msg++,
        conversation_id: convId,
        role: "user",
        content: userText,
        intent: null,
        confidence: null,
        created_at: nowIso(),
      });

      const { intent, confidence } = classifyIntent(userText);
      const llmConfig = getLlmConfig();

      let ragSources = [];
      let toolCreatedTask = null;

      // Always parse direct task creation locally so tasks persist reliably
      const fallback = generateSmartFallbackReply({
        text: userText,
        intent,
        mode,
        workspace,
        selectedDocIds,
        localTime: body.local_time,
      });

      toolCreatedTask = fallback.toolCreatedTask;
      ragSources = fallback.ragSources;

      const convObj = workspace.conversations.find((c) => c.id === convId);
      if (convObj) convObj.updated_at = nowIso();
      saveWorkspace(user.id, workspace);

      return buildSseStreamResponse({
        conversationId: convId,
        intent,
        confidence,
        ragSources,
        toolCreatedTask,
        textGenerator: async (onToken) => {
          let finalReply = "";
          if (llmConfig.apiKey && intent !== "task_create") {
            const topChunks = retrieveTopChunks(userText, workspace.documents, selectedDocIds, 3);
            const ragContext = topChunks.length
              ? `\n\nStudy Notes Context:\n${topChunks.map((c) => `[${c.doc.filename}]: ${c.chunk}`).join("\n\n")}`
              : "";
            const taskContext = `\n\nUser's Pending Tasks (${workspace.tasks.filter((t) => t.status !== "completed").length}):\n${workspace.tasks
              .filter((t) => t.status !== "completed")
              .slice(0, 8)
              .map((t) => `- [${t.priority}] ${t.title}${t.due_date ? ` (due ${t.due_date})` : ""}`)
              .join("\n")}`;

            const systemPrompt = `You are IntelliMate AI, an intelligent personal productivity and study assistant (${mode} mode).${
              body.voice_mode ? " Keep responses concise and natural for spoken dialogue." : ""
            }${taskContext}${ragContext}`;

            const history = convMsgs.slice(-10).map((m) => ({ role: m.role, content: m.content }));
            finalReply = await streamBrowserLlm({
              llmConfig,
              messages: history,
              systemPrompt,
              onToken,
              signal: options.signal,
            });
          } else {
            const words = fallback.reply.split(/(\s+)/);
            for (const w of words) {
              if (options.signal && options.signal.aborted) {
                const abortErr = new Error("Aborted");
                abortErr.name = "AbortError";
                throw abortErr;
              }
              finalReply += w;
              onToken(w);
              await new Promise((r) => setTimeout(r, 14));
            }
          }

          const latestWs = loadWorkspace(user.id);
          const list = latestWs.messagesByConv[convKey] || [];
          list.push({
            id: latestWs.nextIds.msg++,
            conversation_id: convId,
            role: "assistant",
            content: finalReply,
            intent,
            confidence,
            created_at: nowIso(),
          });
          latestWs.messagesByConv[convKey] = list;
          const c = latestWs.conversations.find((x) => x.id === convId);
          if (c) c.updated_at = nowIso();
          saveWorkspace(user.id, latestWs);
          return finalReply;
        },
      });
    }

    return jsonResponse({ detail: `Endpoint not found: ${pathname}` }, 404);
  }

  // ---------------------------------------------------------------------------
  // Fetch Wrapper & Public API
  // ---------------------------------------------------------------------------
  async function runtimeFetch(url, options = {}) {
    const backendUrl = getBackendUrl();
    if (typeof url === "string" && url.startsWith("/api/")) {
      if (backendUrl) {
        return window.fetch(`${backendUrl}${url}`, options);
      }
      if (isStaticHost()) {
        return handleStandaloneApi(url, options);
      }
    }
    return window.fetch(url, options);
  }

  function demoLogin() {
    const users = loadUsers();
    const demoUser = users[0] || { id: 1 };
    localStorage.setItem(STORAGE_KEYS.TOKEN, `web_token_${demoUser.id}`);
    window.location.href = getHomeUrl();
  }

  window.IntelliMateRuntime = {
    isStaticHost,
    isStandaloneMode,
    getBackendUrl,
    getLlmConfig,
    saveConnectionSettings,
    getModeInfo,
    getLoginUrl,
    getHomeUrl,
    fetch: runtimeFetch,
    demoLogin,
    resetDemoData,
  };
})();
