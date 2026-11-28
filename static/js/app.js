/* IntelliMate AI Client Application (Vanilla ES6+)
   Midnight Blue & Electric Purple SaaS Workspace
   Engineered by Esha Rani */

(() => {
  const TOKEN_KEY = "intellimate_token";
  const THEME_KEY = "intellimate_theme_v3";
  const ALARM_PREF_KEY = "intellimate_alarms_enabled";

  const VIEW_TITLES = {
    dashboard: "Dashboard",
    chat: "AI Chat Assistant",
    tasks: "My Tasks",
    scheduler: "Work Scheduler",
    calendar: "Calendar",
    reminders: "Reminders & Alarms",
    analytics: "Productivity Analytics",
    settings: "Settings",
  };

  const state = {
    user: null,
    activeView: "dashboard",
    searchQuery: "",
    conversations: [],
    activeConversationId: null,
    activeMode: "default",
    tasks: [],
    taskFilter: "all",
    fullTaskFilter: "all",
    documents: [],
    selectedDocIds: new Set(),
    calendarMode: "monthly",
    calendarAnchor: new Date(),
    selectedDateKey: toDateKey(new Date()),
    isStreaming: false,
    recognition: null,
    isRecording: false,
    speakingButton: null,
    voiceCallActive: false,
    voiceCallMuted: false,
    isAiSpeaking: false,
    currentUtteranceText: "",
    ttsQueue: [],
    ttsPlaying: false,
    preferredVoice: null,
    streamAbortController: null,
    callSilenceTimer: null,
    callPendingTranscript: "",
    alarmsEnabled: localStorage.getItem(ALARM_PREF_KEY) !== "false",
    dismissedAlarmIds: new Set(),
    alertedAlarmIds: new Set(),
    snoozedUntil: new Map(),
    activeAlarmTask: null,
    alarmRepeatTimer: null,
    alarmExactTimeout: null,
    audioCtx: null,
    audioUnlocked: false,
    activeDetailDoc: null,
  };

  const rt = window.IntelliMateRuntime;
  const loginUrl = rt ? rt.getLoginUrl() : "/login";
  const runtimeFetch = rt ? rt.fetch : window.fetch.bind(window);

  if (!localStorage.getItem(TOKEN_KEY)) {
    window.location.href = loginUrl;
    return;
  }

  function toDateKey(d) {
    const dt = d instanceof Date ? d : new Date(d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const day = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getLocalIsoWithOffset() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const offsetMin = -d.getTimezoneOffset();
    const sign = offsetMin >= 0 ? "+" : "-";
    const absMin = Math.abs(offsetMin);
    const hh = pad(Math.floor(absMin / 60));
    const mm = pad(absMin % 60);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${hh}:${mm}`;
  }

  const els = {
    html: document.documentElement,
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeIcon: document.getElementById("themeIcon"),
    themeLabel: document.getElementById("themeLabel"),
    leftSidebar: document.getElementById("leftSidebar"),
    rightDrawer: document.getElementById("rightDrawer"),
    backdrop: document.getElementById("workspaceBackdrop"),
    toggleLeftSidebarBtn: document.getElementById("toggleLeftSidebarBtn"),
    closeLeftSidebarBtn: document.getElementById("closeLeftSidebarBtn"),
    toggleRightDrawerBtn: document.getElementById("toggleRightDrawerBtn"),
    closeRightDrawerBtn: document.getElementById("closeRightDrawerBtn"),
    navItems: document.querySelectorAll(".sidebar-nav-item[data-view]"),
    currentViewTitle: document.getElementById("currentViewTitle"),
    globalSearchInput: document.getElementById("globalSearchInput"),
    aiStatusText: document.getElementById("aiStatusText"),
    navConvCount: document.getElementById("navConvCount"),
    navPendingTasksBadge: document.getElementById("navPendingTasksBadge"),
    navRemindersBadge: document.getElementById("navRemindersBadge"),
    userAvatar: document.getElementById("userAvatar"),
    userDisplayName: document.getElementById("userDisplayName"),
    userEmail: document.getElementById("userEmail"),
    logoutBtn: document.getElementById("logoutBtn"),
    // Dashboard
    dashWelcomeTitle: document.getElementById("dashWelcomeTitle"),
    dashScheduledCount: document.getElementById("dashScheduledCount"),
    dashPendingCount: document.getElementById("dashPendingCount"),
    dashCompletedCount: document.getElementById("dashCompletedCount"),
    dashOverdueCount: document.getElementById("dashOverdueCount"),
    dashTodaySchedule: document.getElementById("dashTodaySchedule"),
    dashCompletionPct: document.getElementById("dashCompletionPct"),
    dashProductivityBar: document.getElementById("dashProductivityBar"),
    dashProductivitySummary: document.getElementById("dashProductivitySummary"),
    dashRemindersList: document.getElementById("dashRemindersList"),
    dashAddTaskBtn: document.getElementById("dashAddTaskBtn"),
    dashVoiceCallBtn: document.getElementById("dashVoiceCallBtn"),
    dashUploadNotesBtn: document.getElementById("dashUploadNotesBtn"),
    // Chat
    newChatBtn: document.getElementById("newChatBtn"),
    mobileNewChatBtn: document.getElementById("mobileNewChatBtn"),
    clearConvBtn: document.getElementById("clearConvBtn"),
    mobileClearChatBtn: document.getElementById("mobileClearChatBtn"),
    conversationList: document.getElementById("conversationList"),
    modeButtons: document.querySelectorAll(".mode-seg-btn[data-mode]"),
    briefingBtn: document.getElementById("briefingBtn"),
    activeDocsBadge: document.getElementById("activeDocsBadge"),
    activeDocsCount: document.getElementById("activeDocsCount"),
    chatFeed: document.getElementById("chatFeed"),
    emptyState: document.getElementById("emptyState"),
    chatInput: document.getElementById("chatInput"),
    sendBtn: document.getElementById("sendBtn"),
    micBtn: document.getElementById("micBtn"),
    voiceStatus: document.getElementById("voiceStatus"),
    // Tasks View & Modal
    addTaskViewForm: document.getElementById("addTaskViewForm"),
    viewTaskTitle: document.getElementById("viewTaskTitle"),
    viewTaskDesc: document.getElementById("viewTaskDesc"),
    viewTaskPriority: document.getElementById("viewTaskPriority"),
    viewTaskDue: document.getElementById("viewTaskDue"),
    fullTaskFilterBtns: document.querySelectorAll(".full-task-filter"),
    fullTaskList: document.getElementById("fullTaskList"),
    editTaskModalEl: document.getElementById("editTaskModal"),
    editTaskForm: document.getElementById("editTaskForm"),
    editTaskId: document.getElementById("editTaskId"),
    editTaskTitle: document.getElementById("editTaskTitle"),
    editTaskDesc: document.getElementById("editTaskDesc"),
    editTaskPriority: document.getElementById("editTaskPriority"),
    editTaskStatus: document.getElementById("editTaskStatus"),
    editTaskDue: document.getElementById("editTaskDue"),
    // Scheduler & Calendar
    schedulerQuickAddBtn: document.getElementById("schedulerQuickAddBtn"),
    schedulerTimeline: document.getElementById("schedulerTimeline"),
    schedulerUnscheduledList: document.getElementById("schedulerUnscheduledList"),
    calendarRangeLabel: document.getElementById("calendarRangeLabel"),
    calModeBtns: document.querySelectorAll(".cal-mode-btn"),
    calPrevBtn: document.getElementById("calPrevBtn"),
    calTodayBtn: document.getElementById("calTodayBtn"),
    calNextBtn: document.getElementById("calNextBtn"),
    calendarContainer: document.getElementById("calendarContainer"),
    calendarSelectedDayLabel: document.getElementById("calendarSelectedDayLabel"),
    calAddForDayBtn: document.getElementById("calAddForDayBtn"),
    calendarSelectedAgenda: document.getElementById("calendarSelectedAgenda"),
    // Reminders & Analytics & Settings
    remindersTestAlarmBtn: document.getElementById("remindersTestAlarmBtn"),
    remindersOverdueList: document.getElementById("remindersOverdueList"),
    remindersUpcomingList: document.getElementById("remindersUpcomingList"),
    analyticsDonutWrap: document.getElementById("analyticsDonutWrap"),
    analyticsCompletionCaption: document.getElementById("analyticsCompletionCaption"),
    analyticsPriorityBars: document.getElementById("analyticsPriorityBars"),
    analyticsKnowledgeMetrics: document.getElementById("analyticsKnowledgeMetrics"),
    settingsProfileInfo: document.getElementById("settingsProfileInfo"),
    settingsThemeBtn: document.getElementById("settingsThemeBtn"),
    settingsTestAlarmBtn: document.getElementById("settingsTestAlarmBtn"),
    settingsNotifyPermBtn: document.getElementById("settingsNotifyPermBtn"),
    // Voice Call & Alarms
    voiceCallBtn: document.getElementById("voiceCallBtn"),
    voiceCallBar: document.getElementById("voiceCallBar"),
    voiceCallWaveform: document.getElementById("voiceCallWaveform"),
    voiceCallState: document.getElementById("voiceCallState"),
    voiceCallLiveTranscript: document.getElementById("voiceCallLiveTranscript"),
    voiceInterruptBtn: document.getElementById("voiceInterruptBtn"),
    voiceMuteBtn: document.getElementById("voiceMuteBtn"),
    endVoiceCallBtn: document.getElementById("endVoiceCallBtn"),
    alarmToggleBtn: document.getElementById("alarmToggleBtn"),
    alarmBellIcon: document.getElementById("alarmBellIcon"),
    alarmBadgeCount: document.getElementById("alarmBadgeCount"),
    alarmStatusLabel: document.getElementById("alarmStatusLabel"),
    testAlarmBtn: document.getElementById("testAlarmBtn"),
    taskAlarmBanner: document.getElementById("taskAlarmBanner"),
    alarmTaskTitle: document.getElementById("alarmTaskTitle"),
    alarmTaskDue: document.getElementById("alarmTaskDue"),
    alarmDoneBtn: document.getElementById("alarmDoneBtn"),
    alarmSnoozeBtn: document.getElementById("alarmSnoozeBtn"),
    alarmDismissBtn: document.getElementById("alarmDismissBtn"),
    // Right Drawer
    addTaskForm: document.getElementById("addTaskForm"),
    taskTitleInput: document.getElementById("taskTitleInput"),
    taskPriorityInput: document.getElementById("taskPriorityInput"),
    taskDueDateInput: document.getElementById("taskDueDateInput"),
    taskFilterBtns: document.querySelectorAll(".task-filter-btn"),
    taskList: document.getElementById("taskList"),
    pendingTaskCount: document.getElementById("pendingTaskCount"),
    docDropzone: document.getElementById("docDropzone"),
    docUploadInput: document.getElementById("docUploadInput"),
    uploadStatus: document.getElementById("uploadStatus"),
    documentList: document.getElementById("documentList"),
    docCountBadge: document.getElementById("docCountBadge"),
    selectAllDocsBtn: document.getElementById("selectAllDocsBtn"),
    drawerTabBtns: document.querySelectorAll(".drawer-tab-btn"),
    docDetailModalEl: document.getElementById("docDetailModal"),
    docDetailTitle: document.getElementById("docDetailTitle"),
    docDetailBody: document.getElementById("docDetailBody"),
    docDetailSpeakBtn: document.getElementById("docDetailSpeakBtn"),
    docDetailQuizBtn: document.getElementById("docDetailQuizBtn"),
    runtimeModeBadge: document.getElementById("runtimeModeBadge"),
    connectionSettingsForm: document.getElementById("connectionSettingsForm"),
    settingsBackendUrl: document.getElementById("settingsBackendUrl"),
    settingsLlmBaseUrl: document.getElementById("settingsLlmBaseUrl"),
    settingsLlmModel: document.getElementById("settingsLlmModel"),
    settingsLlmApiKey: document.getElementById("settingsLlmApiKey"),
    resetDemoDataBtn: document.getElementById("resetDemoDataBtn"),
    connectionSaveStatus: document.getElementById("connectionSaveStatus"),
  };

  const editTaskModal = window.bootstrap && els.editTaskModalEl
    ? new window.bootstrap.Modal(els.editTaskModalEl)
    : null;
  const docDetailModal = window.bootstrap && els.docDetailModalEl
    ? new window.bootstrap.Modal(els.docDetailModalEl)
    : null;

  if (window.marked) {
    window.marked.setOptions({ breaks: true, gfm: true });
  }

  async function apiFetch(url, options = {}) {
    const token = localStorage.getItem(TOKEN_KEY);
    const headers = new Headers(options.headers || {});
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const response = await runtimeFetch(url, { ...options, headers });
    if (response.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      window.location.href = loginUrl;
      throw new Error("Unauthorized");
    }
    return response;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Theme management
  function applyTheme(theme) {
    els.html.setAttribute("data-bs-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
    if (theme === "dark") {
      els.themeIcon.className = "bi bi-sun";
      els.themeLabel.textContent = "Light";
    } else {
      els.themeIcon.className = "bi bi-moon";
      els.themeLabel.textContent = "Dark";
    }
  }

  applyTheme(localStorage.getItem(THEME_KEY) || "dark");
  function toggleTheme() {
    const next = els.html.getAttribute("data-bs-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  }
  els.themeToggleBtn.addEventListener("click", toggleTheme);
  if (els.settingsThemeBtn) els.settingsThemeBtn.addEventListener("click", toggleTheme);

  // =========================================================================
  // Multi-View Navigation & Global Search
  // =========================================================================
  function switchView(viewName) {
    if (!VIEW_TITLES[viewName]) return;
    state.activeView = viewName;
    els.currentViewTitle.textContent = VIEW_TITLES[viewName];

    els.navItems.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    Object.keys(VIEW_TITLES).forEach((key) => {
      const section = document.getElementById(`view-${key}`);
      if (section) section.classList.toggle("d-none", key !== viewName);
    });

    if (isMobile()) closeMobilePanels();
    renderAllViews();
  }

  els.navItems.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.querySelectorAll("[data-nav-jump]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.navJump));
  });

  if (els.globalSearchInput) {
    els.globalSearchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value.trim().toLowerCase();
      renderAllViews();
    });
  }

  // Responsive Sidebar & Drawer
  function isMobile() {
    return window.innerWidth < 992;
  }

  function closeMobilePanels() {
    els.leftSidebar.classList.remove("mobile-open");
    els.rightDrawer.classList.remove("mobile-open");
    els.backdrop.classList.add("d-none");
  }

  els.toggleLeftSidebarBtn.addEventListener("click", () => {
    if (isMobile()) {
      const opening = !els.leftSidebar.classList.contains("mobile-open");
      closeMobilePanels();
      if (opening) {
        els.leftSidebar.classList.add("mobile-open");
        els.backdrop.classList.remove("d-none");
      }
    } else {
      els.leftSidebar.classList.toggle("collapsed");
    }
  });

  els.toggleRightDrawerBtn.addEventListener("click", () => {
    if (isMobile()) {
      const opening = !els.rightDrawer.classList.contains("mobile-open");
      closeMobilePanels();
      if (opening) {
        els.rightDrawer.classList.add("mobile-open");
        els.backdrop.classList.remove("d-none");
      }
    } else {
      els.rightDrawer.classList.toggle("collapsed");
    }
  });

  els.closeLeftSidebarBtn.addEventListener("click", closeMobilePanels);
  els.closeRightDrawerBtn.addEventListener("click", closeMobilePanels);
  els.backdrop.addEventListener("click", closeMobilePanels);

  els.drawerTabBtns.forEach((btn) => {
    btn.addEventListener("shown.bs.tab", () => {
      els.drawerTabBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  // Quick Dashboard Actions
  if (els.dashAddTaskBtn) {
    els.dashAddTaskBtn.addEventListener("click", () => {
      switchView("tasks");
      els.viewTaskTitle.focus();
    });
  }
  if (els.dashVoiceCallBtn) {
    els.dashVoiceCallBtn.addEventListener("click", () => {
      switchView("chat");
      startVoiceCall();
    });
  }
  if (els.dashUploadNotesBtn) {
    els.dashUploadNotesBtn.addEventListener("click", () => {
      if (els.rightDrawer.classList.contains("collapsed") && !isMobile()) {
        els.rightDrawer.classList.remove("collapsed");
      } else if (isMobile()) {
        els.rightDrawer.classList.add("mobile-open");
        els.backdrop.classList.remove("d-none");
      }
      const notesBtn = document.getElementById("notesTabBtn");
      if (notesBtn && window.bootstrap) {
        window.bootstrap.Tab.getOrCreateInstance(notesBtn).show();
      }
    });
  }

  // Mode segmented control
  function setActiveMode(mode) {
    state.activeMode = mode;
    els.modeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
  }
  els.modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setActiveMode(btn.dataset.mode));
  });

  function setAiStatus(label) {
    if (els.aiStatusText) els.aiStatusText.textContent = label;
  }

  // =========================================================================
  // Markdown Rendering + Highlight.js + DOMPurify
  // =========================================================================
  function scrollToBottom() {
    els.chatFeed.scrollTop = els.chatFeed.scrollHeight;
  }

  function renderMarkdownSafe(markdownText) {
    const rawHtml = window.marked
      ? window.marked.parse(markdownText || "")
      : escapeHtml(markdownText || "");
    const cleanHtml = window.DOMPurify
      ? window.DOMPurify.sanitize(rawHtml)
      : rawHtml;

    const container = document.createElement("div");
    container.className = "markdown-body";
    container.innerHTML = cleanHtml;

    container.querySelectorAll("pre > code").forEach((codeEl) => {
      const preEl = codeEl.parentElement;
      if (window.hljs) window.hljs.highlightElement(codeEl);

      const langClass = Array.from(codeEl.classList).find((c) => c.startsWith("language-"));
      const langLabel = langClass ? langClass.replace("language-", "") : "code";

      const wrapper = document.createElement("div");
      wrapper.className = "code-block-wrapper";

      const header = document.createElement("div");
      header.className = "code-block-header";
      header.innerHTML = `<span>${escapeHtml(langLabel)}</span>`;

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn btn-sm py-0 px-2 text-light border-0";
      copyBtn.style.fontSize = "11.5px";
      copyBtn.innerHTML = '<i class="bi bi-clipboard me-1"></i>Copy';
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(codeEl.textContent || "");
          copyBtn.innerHTML = '<i class="bi bi-check2 me-1"></i>Copied';
          setTimeout(() => {
            copyBtn.innerHTML = '<i class="bi bi-clipboard me-1"></i>Copy';
          }, 1500);
        } catch {
          // Ignore
        }
      });

      header.appendChild(copyBtn);
      preEl.parentNode.insertBefore(wrapper, preEl);
      wrapper.appendChild(header);
      wrapper.appendChild(preEl);
    });

    return container;
  }

  // =========================================================================
  // Speech Synthesis (Natural Voice + Streaming Queue)
  // =========================================================================
  function refreshPreferredVoice() {
    if (!("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;
    const enVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
    const pool = enVoices.length ? enVoices : voices;
    state.preferredVoice =
      pool.find((v) => /natural|neural|online/i.test(v.name)) ||
      pool.find((v) => /aria|jenny|guy|samantha|google us english|daniel/i.test(v.name)) ||
      pool[0];
  }

  if ("speechSynthesis" in window) {
    refreshPreferredVoice();
    window.speechSynthesis.addEventListener("voiceschanged", refreshPreferredVoice);
  }

  function cleanSpeechText(markdownText) {
    return (markdownText || "")
      .replace(/```[\s\S]*?```/g, " Code block omitted. ")
      .replace(/[#*`>_~|]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function stopSpeaking() {
    state.ttsQueue = [];
    state.ttsPlaying = false;
    state.isAiSpeaking = false;
    state.currentUtteranceText = "";
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (state.speakingButton) {
      state.speakingButton.innerHTML = '<i class="bi bi-volume-up"></i><span>Read Aloud</span>';
      state.speakingButton = null;
    }
    if (els.voiceInterruptBtn) els.voiceInterruptBtn.classList.add("d-none");
    setAiStatus(state.voiceCallActive ? "Voice Call Active" : "AI Ready");
  }

  function processTtsQueue() {
    if (!("speechSynthesis" in window) || state.ttsPlaying) return;
    const nextSentence = state.ttsQueue.shift();
    if (!nextSentence) {
      state.isAiSpeaking = false;
      state.currentUtteranceText = "";
      if (els.voiceInterruptBtn) els.voiceInterruptBtn.classList.add("d-none");
      setAiStatus(state.voiceCallActive ? "Voice Call · Listening" : "AI Ready");
      if (state.voiceCallActive && !state.isStreaming) {
        els.voiceCallState.textContent = state.voiceCallMuted
          ? "VOICE CALL · MUTED"
          : "VOICE CALL · LISTENING";
        els.voiceCallLiveTranscript.textContent = "Listening — speak now...";
      }
      return;
    }

    state.ttsPlaying = true;
    state.isAiSpeaking = true;
    state.currentUtteranceText = nextSentence.toLowerCase();
    setAiStatus("AI Speaking");
    if (state.voiceCallActive) {
      els.voiceCallState.textContent = "VOICE CALL · SPEAKING";
      els.voiceInterruptBtn.classList.remove("d-none");
      els.voiceCallLiveTranscript.textContent = nextSentence;
    }

    const utterance = new SpeechSynthesisUtterance(nextSentence);
    if (state.preferredVoice) utterance.voice = state.preferredVoice;
    utterance.rate = 1.06;
    utterance.pitch = 1.0;

    const watchdogMs = Math.max(4000, nextSentence.length * 110);
    const watchdog = setTimeout(() => {
      if (state.ttsPlaying) {
        state.ttsPlaying = false;
        processTtsQueue();
      }
    }, watchdogMs);

    utterance.onend = () => {
      clearTimeout(watchdog);
      state.ttsPlaying = false;
      processTtsQueue();
    };
    utterance.onerror = () => {
      clearTimeout(watchdog);
      state.ttsPlaying = false;
      processTtsQueue();
    };

    try {
      window.speechSynthesis.resume();
    } catch {
      // Ignore
    }
    window.speechSynthesis.speak(utterance);
  }

  function enqueueVoiceSentence(rawText) {
    const clean = cleanSpeechText(rawText);
    if (!clean) return;
    state.ttsQueue.push(clean);
    processTtsQueue();
  }

  function speakText(text, { onComplete = null, button = null } = {}) {
    if (!("speechSynthesis" in window)) {
      if (onComplete) onComplete();
      return;
    }
    stopSpeaking();

    const plainText = cleanSpeechText(text);
    if (!plainText) {
      if (onComplete) onComplete();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(plainText);
    if (state.preferredVoice) utterance.voice = state.preferredVoice;
    utterance.rate = 1.06;
    utterance.onend = () => {
      state.isAiSpeaking = false;
      setAiStatus("AI Ready");
      if (state.speakingButton === button && button) {
        button.innerHTML = '<i class="bi bi-volume-up"></i><span>Read Aloud</span>';
        state.speakingButton = null;
      }
      if (onComplete) onComplete();
    };
    utterance.onerror = () => {
      state.isAiSpeaking = false;
      setAiStatus("AI Ready");
      if (state.speakingButton === button && button) {
        button.innerHTML = '<i class="bi bi-volume-up"></i><span>Read Aloud</span>';
        state.speakingButton = null;
      }
      if (onComplete) onComplete();
    };

    state.isAiSpeaking = true;
    setAiStatus("AI Speaking");
    if (button) {
      state.speakingButton = button;
      button.innerHTML = '<i class="bi bi-stop-circle text-danger"></i><span>Stop</span>';
    }
    window.speechSynthesis.speak(utterance);
  }

  function toggleSpeak(text, btn) {
    if (!("speechSynthesis" in window)) {
      alert("Text-to-speech is not supported in this browser.");
      return;
    }
    if (state.speakingButton === btn) {
      stopSpeaking();
      return;
    }
    speakText(text, { button: btn });
  }

  // =========================================================================
  // Chat Feed & Streaming
  // =========================================================================
  function appendMessageRow({ role, content, intent = null, confidence = null, ragSources = [] }) {
    if (els.emptyState) els.emptyState.classList.add("d-none");

    const row = document.createElement("article");
    row.className = `message-block ${role}`;

    if (role === "user") {
      const promptBox = document.createElement("div");
      promptBox.className = "user-editorial-prompt";
      promptBox.textContent = content;
      row.appendChild(promptBox);
      els.chatFeed.appendChild(row);
      scrollToBottom();
      return { row, bubble: promptBox, meta: null };
    }

    const header = document.createElement("div");
    header.className = "assistant-editorial-header";
    header.innerHTML = `
      <span class="assistant-author-tag">
        <span class="im-logo-mark" style="width: 20px; height: 20px; border-radius: 5px; font-size: 11px;">
          <i class="bi bi-stars"></i>
        </span>
        <span>IntelliMate AI</span>
      </span>
    `;
    row.appendChild(header);

    const body = document.createElement("div");
    body.className = "assistant-editorial-body";
    if (content) {
      body.appendChild(renderMarkdownSafe(content));
    } else {
      body.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
    }
    row.appendChild(body);

    const meta = document.createElement("div");
    meta.className = "message-meta-bar";
    if (content) {
      populateAssistantMeta(meta, content, { intent, confidence, ragSources });
    }
    row.appendChild(meta);

    els.chatFeed.appendChild(row);
    scrollToBottom();
    return { row, bubble: body, meta };
  }

  function populateAssistantMeta(metaEl, finalText, metaInfo) {
    metaEl.innerHTML = "";
    const leftGroup = document.createElement("div");
    leftGroup.className = "d-flex align-items-center flex-wrap gap-2";

    if (metaInfo.intent) {
      const badge = document.createElement("span");
      badge.className = "intent-micro-badge";
      const confStr =
        metaInfo.confidence !== null && metaInfo.confidence !== undefined
          ? ` · ${Number(metaInfo.confidence).toFixed(2)}`
          : "";
      badge.textContent = `INTENT: ${metaInfo.intent.toUpperCase()}${confStr}`;
      leftGroup.appendChild(badge);
    }

    if (metaInfo.ragSources && metaInfo.ragSources.length > 0) {
      const srcSpan = document.createElement("span");
      srcSpan.className = "rag-source-badge";
      const names = [...new Set(metaInfo.ragSources.map((s) => s.filename))].join(", ");
      srcSpan.innerHTML = `<i class="bi bi-file-earmark-text me-1"></i>${escapeHtml(names)}`;
      leftGroup.appendChild(srcSpan);
    }

    const rightGroup = document.createElement("div");
    rightGroup.className = "d-flex align-items-center gap-1";

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "meta-action-btn";
    speakBtn.innerHTML = '<i class="bi bi-volume-up"></i><span>Read Aloud</span>';
    speakBtn.addEventListener("click", () => toggleSpeak(finalText, speakBtn));

    const copyReplyBtn = document.createElement("button");
    copyReplyBtn.type = "button";
    copyReplyBtn.className = "meta-action-btn";
    copyReplyBtn.innerHTML = '<i class="bi bi-clipboard"></i><span>Copy</span>';
    copyReplyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(finalText || "");
        copyReplyBtn.innerHTML = '<i class="bi bi-check2"></i><span>Copied</span>';
        setTimeout(() => {
          copyReplyBtn.innerHTML = '<i class="bi bi-clipboard"></i><span>Copy</span>';
        }, 1500);
      } catch {
        // Ignore
      }
    });

    rightGroup.appendChild(speakBtn);
    rightGroup.appendChild(copyReplyBtn);
    metaEl.appendChild(leftGroup);
    metaEl.appendChild(rightGroup);
  }

  async function sendMessage(overrideText = null, { fromVoiceCall = false } = {}) {
    const text = (overrideText !== null ? overrideText : els.chatInput.value).trim();
    if (!text) return;

    if (state.activeView !== "chat") switchView("chat");
    if (state.isStreaming || state.isAiSpeaking) {
      interruptAssistantTurn({ resumeListening: false });
    }

    state.isStreaming = true;
    els.sendBtn.disabled = true;
    setAiStatus("AI Thinking...");
    if (overrideText === null) {
      els.chatInput.value = "";
      autoResizeTextarea();
    }

    if (fromVoiceCall && state.voiceCallActive) {
      els.voiceCallState.textContent = "VOICE CALL · THINKING";
      els.voiceCallLiveTranscript.textContent = `"${text}"`;
      els.voiceInterruptBtn.classList.remove("d-none");
    }

    appendMessageRow({ role: "user", content: text });
    const assistantNodes = appendMessageRow({ role: "assistant", content: "" });

    let accumulated = "";
    let spokenBuffer = "";
    let isFirstVoiceClause = true;
    let metaInfo = { intent: null, confidence: null, ragSources: [] };
    let wasAborted = false;

    const controller = new AbortController();
    state.streamAbortController = controller;

    try {
      const response = await apiFetch("/api/chat/stream", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({
          conversation_id: state.activeConversationId,
          message: text,
          mode: state.activeMode,
          document_ids: state.selectedDocIds.size > 0 ? Array.from(state.selectedDocIds) : null,
          voice_mode: fromVoiceCall,
          local_time: getLocalIsoWithOffset(),
        }),
      });

      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const rawEvent of events) {
          if (!rawEvent.trim()) continue;
          let eventType = "message";
          let dataStr = "";

          for (const line of rawEvent.split("\n")) {
            if (line.startsWith("event:")) eventType = line.slice(6).trim();
            else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);

          if (eventType === "meta") {
            state.activeConversationId = payload.conversation_id;
            metaInfo = {
              intent: payload.intent,
              confidence: payload.confidence,
              ragSources: payload.rag_sources || [],
            };
          } else if (eventType === "tool") {
            if (payload.name === "create_task") await loadTasks();
          } else if (eventType === "token") {
            const chunkText = payload.text || "";
            accumulated += chunkText;
            assistantNodes.bubble.innerHTML = "";
            assistantNodes.bubble.appendChild(renderMarkdownSafe(accumulated));
            scrollToBottom();

            if (fromVoiceCall && state.voiceCallActive) {
              spokenBuffer += chunkText;
              let sentenceMatch;
              while ((sentenceMatch = spokenBuffer.match(/^([\s\S]*?(?:[.!?](?=\s|$)|\n+))/))) {
                const readySentence = sentenceMatch[1].trim();
                spokenBuffer = spokenBuffer.slice(sentenceMatch[1].length);
                if (readySentence) {
                  isFirstVoiceClause = false;
                  enqueueVoiceSentence(readySentence);
                }
              }
              if (isFirstVoiceClause && spokenBuffer.length >= 38) {
                const clauseMatch = spokenBuffer.match(/^([\s\S]{25,}?[,;:])\s+/);
                if (clauseMatch) {
                  isFirstVoiceClause = false;
                  const firstClause = clauseMatch[1].trim();
                  spokenBuffer = spokenBuffer.slice(clauseMatch[0].length);
                  enqueueVoiceSentence(firstClause);
                }
              }
            }
          } else if (eventType === "done") {
            const finalText = payload.full_text || accumulated;
            accumulated = finalText;
            assistantNodes.bubble.innerHTML = "";
            assistantNodes.bubble.appendChild(renderMarkdownSafe(finalText));
            populateAssistantMeta(assistantNodes.meta, finalText, metaInfo);
            loadConversations();

            if (fromVoiceCall && state.voiceCallActive) {
              if (!accumulated.trim()) enqueueVoiceSentence(finalText);
              else if (spokenBuffer.trim()) {
                enqueueVoiceSentence(spokenBuffer.trim());
                spokenBuffer = "";
              }
            }
          }
        }
      }
    } catch (err) {
      if (err.name === "AbortError") {
        wasAborted = true;
        const partial = accumulated ? `${accumulated}\n\n*(Interrupted)*` : "*(Interrupted)*";
        assistantNodes.bubble.innerHTML = "";
        assistantNodes.bubble.appendChild(renderMarkdownSafe(partial));
      } else {
        assistantNodes.bubble.innerHTML = `<div class="text-danger small">Failed to stream response: ${escapeHtml(err.message)}</div>`;
      }
    } finally {
      state.streamAbortController = null;
      state.isStreaming = false;
      els.sendBtn.disabled = false;
      scrollToBottom();
      if (!state.isAiSpeaking) setAiStatus(state.voiceCallActive ? "Voice Call Active" : "AI Ready");

      if (fromVoiceCall && state.voiceCallActive && !wasAborted) {
        if (spokenBuffer.trim()) {
          enqueueVoiceSentence(spokenBuffer.trim());
          spokenBuffer = "";
        }
        if (!state.ttsPlaying && state.ttsQueue.length === 0) {
          els.voiceInterruptBtn.classList.add("d-none");
          els.voiceCallState.textContent = state.voiceCallMuted
            ? "VOICE CALL · MUTED"
            : "VOICE CALL · LISTENING";
          els.voiceCallLiveTranscript.textContent = "Listening — speak now...";
        }
      }
    }
  }

  // Conversations
  async function loadConversations() {
    const res = await apiFetch("/api/conversations");
    if (!res.ok) return;
    state.conversations = await res.json();
    if (els.navConvCount) els.navConvCount.textContent = state.conversations.length;
    renderConversationList();
    renderAnalyticsView();
  }

  function groupConversations(convs) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 7 * 24 * 60 * 60 * 1000;
    const groups = { Today: [], "Previous 7 Days": [], Older: [] };
    convs.forEach((conv) => {
      const ts = new Date(conv.updated_at || conv.created_at).getTime();
      if (ts >= startOfToday) groups.Today.push(conv);
      else if (ts >= sevenDaysAgo) groups["Previous 7 Days"].push(conv);
      else groups.Older.push(conv);
    });
    return groups;
  }

  function renderConversationList() {
    const q = state.searchQuery;
    const filtered = q
      ? state.conversations.filter((c) => c.title.toLowerCase().includes(q))
      : state.conversations;

    if (!filtered.length) {
      els.conversationList.innerHTML =
        '<div class="text-secondary small text-center py-4">No threads yet.</div>';
      return;
    }

    els.conversationList.innerHTML = "";
    const grouped = groupConversations(filtered);

    Object.entries(grouped).forEach(([label, items]) => {
      if (!items.length) return;
      const groupLabel = document.createElement("div");
      groupLabel.className = "conv-group-label";
      groupLabel.textContent = label;
      els.conversationList.appendChild(groupLabel);

      items.forEach((conv) => {
        const item = document.createElement("div");
        item.className = `conversation-item d-flex align-items-center justify-content-between gap-2 mb-1 ${
          conv.id === state.activeConversationId ? "active" : ""
        }`;
        const titleSpan = document.createElement("span");
        titleSpan.className = "text-truncate flex-grow-1";
        titleSpan.textContent = conv.title;

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-link btn-sm p-0 delete-conv-btn";
        delBtn.title = "Delete thread";
        delBtn.innerHTML = '<i class="bi bi-trash3"></i>';
        delBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          await deleteConversation(conv.id);
        });

        item.appendChild(titleSpan);
        item.appendChild(delBtn);
        item.addEventListener("click", () => selectConversation(conv.id));
        els.conversationList.appendChild(item);
      });
    });
  }

  async function selectConversation(convId) {
    state.activeConversationId = convId;
    renderConversationList();
    const res = await apiFetch(`/api/conversations/${convId}/messages`);
    if (!res.ok) return;
    const messages = await res.json();
    clearChatFeed();
    if (messages.length === 0 && els.emptyState) {
      els.emptyState.classList.remove("d-none");
      return;
    }
    messages.forEach((msg) =>
      appendMessageRow({
        role: msg.role,
        content: msg.content,
        intent: msg.intent,
        confidence: msg.confidence,
      })
    );
  }

  async function deleteConversation(convId) {
    const res = await apiFetch(`/api/conversations/${convId}`, { method: "DELETE" });
    if (res.ok) {
      if (state.activeConversationId === convId) startNewChat();
      await loadConversations();
    }
  }

  function clearChatFeed() {
    Array.from(els.chatFeed.children).forEach((child) => {
      if (child !== els.emptyState) child.remove();
    });
  }

  function startNewChat() {
    state.activeConversationId = null;
    clearChatFeed();
    if (els.emptyState) els.emptyState.classList.remove("d-none");
    renderConversationList();
    if (els.chatInput) els.chatInput.focus();
  }

  async function handleClearActiveConversation() {
    if (state.activeConversationId) {
      await deleteConversation(state.activeConversationId);
    } else {
      startNewChat();
    }
  }

  els.newChatBtn.addEventListener("click", startNewChat);
  if (els.mobileNewChatBtn) els.mobileNewChatBtn.addEventListener("click", startNewChat);
  if (els.clearConvBtn) els.clearConvBtn.addEventListener("click", handleClearActiveConversation);
  if (els.mobileClearChatBtn) els.mobileClearChatBtn.addEventListener("click", handleClearActiveConversation);

  els.briefingBtn.addEventListener("click", async () => {
    try {
      const res = await apiFetch("/api/tasks/briefing");
      if (!res.ok) return;
      const briefing = await res.json();
      switchView("chat");
      appendMessageRow({
        role: "assistant",
        content: briefing.summary_text,
        intent: "task_query",
        confidence: 1.0,
      });
    } catch {
      // Handled
    }
  });

  document.querySelectorAll(".quick-prompt").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.mode) setActiveMode(btn.dataset.mode);
      sendMessage(btn.dataset.prompt);
    });
  });

  function autoResizeTextarea() {
    els.chatInput.style.height = "auto";
    els.chatInput.style.height = `${Math.min(els.chatInput.scrollHeight, 150)}px`;
  }

  els.chatInput.addEventListener("input", autoResizeTextarea);
  els.chatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(null, { fromVoiceCall: state.voiceCallActive });
    }
  });
  els.sendBtn.addEventListener("click", () =>
    sendMessage(null, { fromVoiceCall: state.voiceCallActive })
  );

  // =========================================================================
  // Web Speech API: Dictation + Face-to-Face Voice Call
  // =========================================================================
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  function isLikelyEchoOfAi(spokenText) {
    const aiText = (state.currentUtteranceText || "").trim();
    if (!aiText) return false;
    const words = spokenText
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (!words.length) return true;
    const matching = words.filter((w) => aiText.includes(w));
    return matching.length / words.length >= 0.6;
  }

  function interruptAssistantTurn({ resumeListening = true } = {}) {
    const wasSpeakingOrStreaming = state.isAiSpeaking || state.isStreaming;
    stopSpeaking();
    if (state.streamAbortController) {
      try {
        state.streamAbortController.abort();
      } catch {
        // Ignore
      }
      state.streamAbortController = null;
    }
    state.callPendingTranscript = "";
    if (state.callSilenceTimer) {
      clearTimeout(state.callSilenceTimer);
      state.callSilenceTimer = null;
    }
    if (state.voiceCallActive && resumeListening) {
      els.voiceCallState.textContent = "VOICE CALL · LISTENING";
      els.voiceCallLiveTranscript.textContent = "Interrupted — listening to you...";
      if (wasSpeakingOrStreaming && state.isRecording && state.recognition) {
        try {
          state.recognition.stop();
        } catch {
          ensureVoiceCallRecognitionRunning();
        }
      } else {
        ensureVoiceCallRecognitionRunning();
      }
    }
  }

  function ensureVoiceCallRecognitionRunning() {
    if (!state.recognition || !state.voiceCallActive || state.voiceCallMuted) return;
    if (!state.isRecording) {
      try {
        state.recognition.continuous = true;
        state.recognition.interimResults = true;
        state.recognition.start();
      } catch {
        // Ignore
      }
    }
  }

  function startVoiceCall() {
    if (!SpeechRecognition) {
      alert("Live Voice Call requires Web Speech API (available in Chrome or Edge).");
      return;
    }
    stopSpeaking();
    if ("speechSynthesis" in window) {
      try {
        const unlock = new SpeechSynthesisUtterance(" ");
        unlock.volume = 0;
        window.speechSynthesis.speak(unlock);
      } catch {
        // Ignore
      }
    }

    state.voiceCallActive = true;
    state.voiceCallMuted = false;
    state.callPendingTranscript = "";
    setAiStatus("Voice Call Active");
    els.voiceCallBtn.classList.add("active");
    els.voiceCallBar.classList.remove("d-none");
    els.voiceCallBar.classList.add("d-flex");
    els.voiceCallState.textContent = "VOICE CALL · CONNECTING";
    els.voiceCallLiveTranscript.textContent = "Starting microphone...";
    els.voiceMuteBtn.innerHTML = '<i class="bi bi-mic"></i><span>Mute</span>';
    ensureVoiceCallRecognitionRunning();
  }

  function endVoiceCall() {
    state.voiceCallActive = false;
    state.voiceCallMuted = false;
    if (state.callSilenceTimer) {
      clearTimeout(state.callSilenceTimer);
      state.callSilenceTimer = null;
    }
    state.callPendingTranscript = "";
    interruptAssistantTurn({ resumeListening: false });
    if (state.recognition && state.isRecording) {
      try {
        state.recognition.stop();
      } catch {
        // Ignore
      }
    }
    els.voiceCallBtn.classList.remove("active");
    els.voiceCallBar.classList.add("d-none");
    els.voiceCallBar.classList.remove("d-flex");
    setAiStatus("AI Ready");
  }

  els.voiceCallBtn.addEventListener("click", () => {
    if (state.voiceCallActive) endVoiceCall();
    else startVoiceCall();
  });
  els.endVoiceCallBtn.addEventListener("click", endVoiceCall);
  els.voiceInterruptBtn.addEventListener("click", () => interruptAssistantTurn({ resumeListening: true }));
  els.voiceMuteBtn.addEventListener("click", () => {
    if (!state.voiceCallActive) return;
    state.voiceCallMuted = !state.voiceCallMuted;
    if (state.voiceCallMuted) {
      els.voiceMuteBtn.innerHTML = '<i class="bi bi-mic-mute text-danger"></i><span>Unmute</span>';
      els.voiceCallState.textContent = "VOICE CALL · MUTED";
      els.voiceCallLiveTranscript.textContent = "Microphone muted";
      if (state.isRecording && state.recognition) state.recognition.stop();
    } else {
      els.voiceMuteBtn.innerHTML = '<i class="bi bi-mic"></i><span>Mute</span>';
      els.voiceCallState.textContent = state.isAiSpeaking
        ? "VOICE CALL · SPEAKING"
        : "VOICE CALL · LISTENING";
      els.voiceCallLiveTranscript.textContent = "Listening — speak now...";
      ensureVoiceCallRecognitionRunning();
    }
  });

  if (!SpeechRecognition) {
    els.micBtn.title = "Voice input not supported in this browser";
    els.micBtn.disabled = true;
  } else {
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    state.recognition = recognition;

    let baseText = "";
    let callProcessedResultIndex = 0;

    function commitVoiceCallTurn() {
      if (state.callSilenceTimer) {
        clearTimeout(state.callSilenceTimer);
        state.callSilenceTimer = null;
      }
      const spoken = state.callPendingTranscript.trim();
      state.callPendingTranscript = "";
      if (spoken && state.voiceCallActive && !state.voiceCallMuted) {
        sendMessage(spoken, { fromVoiceCall: true });
      }
    }

    recognition.onstart = () => {
      state.isRecording = true;
      callProcessedResultIndex = 0;
      state.callPendingTranscript = "";
      baseText = state.voiceCallActive ? "" : (els.chatInput.value ? els.chatInput.value + " " : "");
      els.micBtn.classList.add("recording");
      if (state.voiceCallActive) {
        if (!state.isAiSpeaking && !state.isStreaming) {
          els.voiceCallState.textContent = "VOICE CALL · LISTENING";
          els.voiceCallLiveTranscript.textContent = "Listening — speak now...";
        }
      } else {
        els.voiceStatus.classList.remove("d-none");
        els.voiceStatus.classList.add("d-inline-flex");
      }
    };

    recognition.onspeechstart = () => {
      if (state.voiceCallActive && !state.isAiSpeaking && !state.isStreaming) {
        els.voiceCallLiveTranscript.textContent = "Hearing you...";
      }
    };

    recognition.onresult = (event) => {
      if (!state.voiceCallActive) {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        els.chatInput.value = baseText + transcript;
        autoResizeTextarea();
        return;
      }

      let turnTranscript = "";
      let hasFinalSegment = false;
      for (let i = callProcessedResultIndex; i < event.results.length; i++) {
        turnTranscript += event.results[i][0].transcript;
        if (event.results[i].isFinal) hasFinalSegment = true;
      }
      const cleaned = turnTranscript.trim();
      if (!cleaned) return;

      if (state.isAiSpeaking || state.isStreaming) {
        const stopCommands = /^(stop|wait|hold on|quiet|shut up|pause|cancel|excuse me)$/i;
        if (stopCommands.test(cleaned)) {
          callProcessedResultIndex = event.results.length;
          interruptAssistantTurn({ resumeListening: true });
          return;
        }
        if (isLikelyEchoOfAi(cleaned)) {
          if (hasFinalSegment) callProcessedResultIndex = event.results.length;
          return;
        }
        interruptAssistantTurn({ resumeListening: false });
        els.voiceCallState.textContent = "VOICE CALL · LISTENING";
      }

      state.callPendingTranscript = cleaned;
      els.voiceCallLiveTranscript.textContent = `"${cleaned}"`;

      if (hasFinalSegment) callProcessedResultIndex = event.results.length;

      if (state.callSilenceTimer) clearTimeout(state.callSilenceTimer);
      state.callSilenceTimer = setTimeout(
        () => commitVoiceCallTurn(),
        hasFinalSegment ? 120 : 550
      );
    };

    recognition.onerror = (event) => {
      state.isRecording = false;
      els.micBtn.classList.remove("recording");
      els.voiceStatus.classList.add("d-none");
      els.voiceStatus.classList.remove("d-inline-flex");
      if (!state.voiceCallActive) return;

      const errCode = event?.error || "unknown";
      if (errCode === "not-allowed" || errCode === "service-not-allowed") {
        els.voiceCallState.textContent = "VOICE CALL · MIC BLOCKED";
        els.voiceCallLiveTranscript.textContent =
          "Microphone permission denied — allow mic access in browser address bar.";
        return;
      }
      if (errCode === "network") {
        els.voiceCallState.textContent = "VOICE CALL · SPEECH NETWORK ERROR";
        els.voiceCallLiveTranscript.textContent =
          "Browser speech service unreachable — check internet or use Chrome.";
        setTimeout(ensureVoiceCallRecognitionRunning, 1500);
        return;
      }
      if (errCode === "audio-capture") {
        els.voiceCallState.textContent = "VOICE CALL · NO MICROPHONE";
        els.voiceCallLiveTranscript.textContent =
          "No working microphone detected — check Windows mic settings.";
        setTimeout(ensureVoiceCallRecognitionRunning, 1500);
        return;
      }
      if (!state.voiceCallMuted) setTimeout(ensureVoiceCallRecognitionRunning, 200);
    };

    recognition.onend = () => {
      state.isRecording = false;
      els.micBtn.classList.remove("recording");
      els.voiceStatus.classList.add("d-none");
      els.voiceStatus.classList.remove("d-inline-flex");

      if (state.voiceCallActive) {
        if (state.callPendingTranscript.trim() && !state.isAiSpeaking && !state.isStreaming) {
          commitVoiceCallTurn();
        }
        if (!state.voiceCallMuted) setTimeout(ensureVoiceCallRecognitionRunning, 120);
      }
    };

    els.micBtn.addEventListener("click", () => {
      if (state.voiceCallActive) {
        endVoiceCall();
        return;
      }
      recognition.continuous = false;
      recognition.interimResults = true;
      if (state.isRecording) recognition.stop();
      else recognition.start();
    });
  }

  // =========================================================================
  // Loud Automatic Task Alarm Engine (Audio Unlock + Exact Timer + Voice Note)
  // =========================================================================
  function unlockAudioEngine() {
    if (state.audioUnlocked) return;
    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (AudioContextCls) {
        if (!state.audioCtx) state.audioCtx = new AudioContextCls();
        if (state.audioCtx.state === "suspended") state.audioCtx.resume();
      }
      if ("speechSynthesis" in window) {
        const silent = new SpeechSynthesisUtterance(" ");
        silent.volume = 0;
        window.speechSynthesis.speak(silent);
      }
      state.audioUnlocked = true;
    } catch {
      // Retry on next gesture
    }
  }

  document.addEventListener("pointerdown", unlockAudioEngine, { passive: true });
  document.addEventListener("keydown", unlockAudioEngine, { passive: true });

  function stopAlarmLoop() {
    if (state.alarmRepeatTimer) {
      clearInterval(state.alarmRepeatTimer);
      state.alarmRepeatTimer = null;
    }
  }

  function playAlarmChime() {
    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCls) return;
      if (!state.audioCtx) state.audioCtx = new AudioContextCls();
      if (state.audioCtx.state === "suspended") state.audioCtx.resume();

      const ctx = state.audioCtx;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.connect(ctx.destination);

      const now = ctx.currentTime;
      // Clear high-pitch triple-burst alarm siren/chime at full gain
      [0, 0.48, 0.96].forEach((offset) => {
        [1046.5, 1396.91, 1760.0].forEach((freq, idx) => {
          const t = now + offset + idx * 0.11;
          const osc = ctx.createOscillator();
          const oscHarmonic = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          oscHarmonic.type = "sine";
          osc.frequency.setValueAtTime(freq, t);
          oscHarmonic.frequency.setValueAtTime(freq * 1.5, t);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.exponentialRampToValueAtTime(0.95, t + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
          osc.connect(gain);
          oscHarmonic.connect(gain);
          gain.connect(compressor);
          osc.start(t);
          oscHarmonic.start(t);
          osc.stop(t + 0.34);
          oscHarmonic.stop(t + 0.34);
        });
      });
    } catch {
      // Web Audio blocked before user gesture
    }
  }

  function speakAlarmNotice(task) {
    if (!("speechSynthesis" in window) || state.voiceCallActive) return;
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
      const noteDetail = task.description ? ` Note: ${task.description}.` : "";
      const script =
        `Attention! Urgent task alarm for ${task.title}.${noteDetail} ` +
        `Your scheduled time has arrived. Please start and complete this task quickly!`;
      const msg = new SpeechSynthesisUtterance(script);
      if (state.preferredVoice) msg.voice = state.preferredVoice;
      msg.volume = 1.0;
      msg.rate = 1.03;
      msg.pitch = 1.15; // Clear, bright high voice
      window.speechSynthesis.speak(msg);
    } catch {
      // Ignore TTS errors
    }
  }

  function updateAlarmUI(dueTasksCount = 0) {
    if (els.alarmStatusLabel) {
      els.alarmStatusLabel.textContent = state.alarmsEnabled ? "ALARMS: ON" : "ALARMS: MUTED";
    }
    els.alarmBellIcon.className = state.alarmsEnabled
      ? (dueTasksCount > 0 ? "bi bi-bell-fill alarm-bell-active" : "bi bi-bell")
      : "bi bi-bell-slash text-secondary";
    if (dueTasksCount > 0 && state.alarmsEnabled) {
      els.alarmBadgeCount.textContent = dueTasksCount;
      els.alarmBadgeCount.classList.remove("d-none");
    } else {
      els.alarmBadgeCount.classList.add("d-none");
    }
    if (els.navRemindersBadge) els.navRemindersBadge.textContent = dueTasksCount;
  }

  function triggerTaskAlarm(task, isTest = false) {
    state.activeAlarmTask = task;
    els.alarmTaskTitle.textContent = task.title;
    els.alarmTaskDue.textContent = task.due_date
      ? `(${new Date(task.due_date).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })})`
      : "";
    els.taskAlarmBanner.classList.remove("d-none");
    els.taskAlarmBanner.classList.add("d-flex");

    playAlarmChime();
    setTimeout(() => speakAlarmNotice(task), 1350);

    stopAlarmLoop();
    if (!isTest) {
      state.alarmRepeatTimer = setInterval(() => {
        if (!state.alarmsEnabled || !state.activeAlarmTask) {
          stopAlarmLoop();
          return;
        }
        playAlarmChime();
        setTimeout(() => {
          if (state.alarmsEnabled && state.activeAlarmTask) {
            speakAlarmNotice(state.activeAlarmTask);
          }
        }, 1350);
      }, 12000);
    }

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(isTest ? "IntelliMate Alarm Test" : "IntelliMate Task Alarm!", {
          body: `${task.title} — Please complete this task quickly! (${task.priority.toUpperCase()})`,
          requireInteraction: true,
        });
      } catch {
        // Ignore
      }
    }
  }

  function scheduleNextTaskAlarmTimeout() {
    if (state.alarmExactTimeout) {
      clearTimeout(state.alarmExactTimeout);
      state.alarmExactTimeout = null;
    }
    if (!state.alarmsEnabled) return;
    const now = Date.now();
    const upcoming = state.tasks
      .filter((t) => t.status === "pending" && t.due_date && !state.dismissedAlarmIds.has(t.id))
      .map((t) => ({ task: t, dueMs: new Date(t.due_date).getTime() }))
      .filter((item) => item.dueMs > now)
      .sort((a, b) => a.dueMs - b.dueMs);

    if (upcoming.length) {
      const delay = Math.min(2147483647, Math.max(250, upcoming[0].dueMs - now + 150));
      state.alarmExactTimeout = setTimeout(() => checkTaskAlarms(), delay);
    }
  }

  function checkTaskAlarms() {
    const now = Date.now();
    const pendingDue = state.tasks
      .filter((t) => {
        if (t.status !== "pending" || !t.due_date) return false;
        return new Date(t.due_date).getTime() <= now;
      })
      .sort((a, b) => new Date(b.due_date).getTime() - new Date(a.due_date).getTime());

    updateAlarmUI(pendingDue.length);
    scheduleNextTaskAlarmTimeout();
    if (!state.alarmsEnabled || !pendingDue.length) return;

    const eligible = pendingDue.filter((task) => {
      if (state.dismissedAlarmIds.has(task.id)) return false;
      const snoozeTime = state.snoozedUntil.get(task.id);
      return !(snoozeTime && now < snoozeTime);
    });
    if (!eligible.length) return;

    // Prioritize any newly-due task that has not alerted yet!
    const freshDue = eligible.find((t) => !state.alertedAlarmIds.has(t.id));
    if (freshDue) {
      state.alertedAlarmIds.add(freshDue.id);
      triggerTaskAlarm(freshDue);
      return;
    }

    if (!state.activeAlarmTask) {
      const nextTask = eligible[0];
      state.alertedAlarmIds.add(nextTask.id);
      triggerTaskAlarm(nextTask);
    }
  }

  async function runTestAlarm() {
    if ("Notification" in window && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore
      }
    }
    const sample = state.tasks.find((t) => t.status === "pending") || {
      id: -1,
      title: "Sample Study Reminder",
      priority: "high",
      due_date: new Date().toISOString(),
    };
    triggerTaskAlarm(sample, true);
  }

  els.alarmToggleBtn.addEventListener("click", async () => {
    state.alarmsEnabled = !state.alarmsEnabled;
    localStorage.setItem(ALARM_PREF_KEY, String(state.alarmsEnabled));
    if (state.alarmsEnabled && "Notification" in window && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore
      }
    }
    if (!state.alarmsEnabled) {
      stopAlarmLoop();
      els.taskAlarmBanner.classList.add("d-none");
      els.taskAlarmBanner.classList.remove("d-flex");
    }
    checkTaskAlarms();
  });

  if (els.testAlarmBtn) els.testAlarmBtn.addEventListener("click", runTestAlarm);
  if (els.remindersTestAlarmBtn) els.remindersTestAlarmBtn.addEventListener("click", runTestAlarm);
  if (els.settingsTestAlarmBtn) els.settingsTestAlarmBtn.addEventListener("click", runTestAlarm);
  if (els.settingsNotifyPermBtn) {
    els.settingsNotifyPermBtn.addEventListener("click", async () => {
      if ("Notification" in window) {
        const perm = await Notification.requestPermission();
        els.settingsNotifyPermBtn.textContent = perm === "granted" ? "Enabled" : perm;
      }
    });
  }

  els.alarmDoneBtn.addEventListener("click", async () => {
    const task = state.activeAlarmTask;
    stopAlarmLoop();
    els.taskAlarmBanner.classList.add("d-none");
    els.taskAlarmBanner.classList.remove("d-flex");
    state.activeAlarmTask = null;
    if (task && task.id > 0) {
      await apiFetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed" }),
      });
      await loadTasks();
    }
  });

  els.alarmSnoozeBtn.addEventListener("click", () => {
    const task = state.activeAlarmTask;
    stopAlarmLoop();
    els.taskAlarmBanner.classList.add("d-none");
    els.taskAlarmBanner.classList.remove("d-flex");
    state.activeAlarmTask = null;
    if (task && task.id > 0) {
      state.alertedAlarmIds.delete(task.id);
      state.snoozedUntil.set(task.id, Date.now() + 5 * 60 * 1000);
    }
  });

  els.alarmDismissBtn.addEventListener("click", () => {
    const task = state.activeAlarmTask;
    stopAlarmLoop();
    els.taskAlarmBanner.classList.add("d-none");
    els.taskAlarmBanner.classList.remove("d-flex");
    state.activeAlarmTask = null;
    if (task && task.id > 0) state.dismissedAlarmIds.add(task.id);
  });

  // =========================================================================
  // Tasks CRUD, Modal Editing, & Semantic Status Helpers
  // =========================================================================
  function getTaskSemanticState(task) {
    if (task.status === "completed") return "completed";
    if (task.due_date) {
      const dueMs = new Date(task.due_date).getTime();
      if (dueMs <= Date.now()) return "overdue";
      return "scheduled";
    }
    return "pending";
  }

  function openEditTaskModal(task) {
    if (!editTaskModal) return;
    els.editTaskId.value = task.id;
    els.editTaskTitle.value = task.title || "";
    els.editTaskDesc.value = task.description || "";
    els.editTaskPriority.value = task.priority || "medium";
    els.editTaskStatus.value = task.status || "pending";
    if (task.due_date) {
      const dt = new Date(task.due_date);
      const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      els.editTaskDue.value = localIso;
    } else {
      els.editTaskDue.value = "";
    }
    editTaskModal.show();
  }

  if (els.editTaskForm) {
    els.editTaskForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = els.editTaskId.value;
      const dueRaw = els.editTaskDue.value;
      const res = await apiFetch(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: els.editTaskTitle.value.trim(),
          description: els.editTaskDesc.value.trim() || null,
          priority: els.editTaskPriority.value,
          status: els.editTaskStatus.value,
          due_date: dueRaw ? new Date(dueRaw).toISOString() : null,
        }),
      });
      if (res.ok) {
        if (editTaskModal) editTaskModal.hide();
        await loadTasks();
      }
    });
  }

  async function loadTasks() {
    const res = await apiFetch("/api/tasks");
    if (!res.ok) return;
    state.tasks = await res.json();
    renderAllViews();
    checkTaskAlarms();
  }

  function createTaskCardElement(task, { showDescription = true } = {}) {
    const sem = getTaskSemanticState(task);
    const pillClass = {
      completed: "status-completed",
      overdue: "status-overdue",
      scheduled: "status-scheduled",
      pending: "status-pending",
    }[sem];
    const pillLabel = {
      completed: "Completed",
      overdue: "Overdue",
      scheduled: "Scheduled",
      pending: "Pending",
    }[sem];

    const dueLabel = task.due_date
      ? new Date(task.due_date).toLocaleString([], {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";

    const card = document.createElement("div");
    card.className = `task-row ${task.status === "completed" ? "completed" : ""}`;
    card.innerHTML = `
      <div class="d-flex align-items-start gap-2">
        <input type="checkbox" class="form-check-input mt-1 flex-shrink-0 task-toggle" ${task.status === "completed" ? "checked" : ""} />
        <div class="flex-grow-1 min-width-0">
          <div class="d-flex align-items-center justify-content-between gap-2">
            <span class="small fw-semibold task-title">${escapeHtml(task.title)}</span>
            <span class="status-pill ${pillClass}">${pillLabel}</span>
          </div>
          ${showDescription && task.description ? `<div class="text-secondary mt-1" style="font-size: 0.78rem;">${escapeHtml(task.description)}</div>` : ""}
          <div class="d-flex align-items-center gap-3 mt-1 flex-wrap">
            <span class="d-inline-flex align-items-center gap-1 im-mono text-secondary" style="font-size: 11px;">
              <span class="priority-dot ${escapeHtml(task.priority)}"></span>
              <span>${escapeHtml(task.priority.toUpperCase())}</span>
            </span>
            ${dueLabel ? `<span class="im-mono ${sem === "overdue" ? "text-danger" : "text-secondary"}" style="font-size: 11px;"><i class="bi bi-clock me-1"></i>${escapeHtml(dueLabel)}</span>` : ""}
          </div>
        </div>
        <div class="d-flex align-items-center gap-1 flex-shrink-0">
          <button type="button" class="im-btn-ghost p-1 task-edit" title="Edit task"><i class="bi bi-pencil"></i></button>
          <button type="button" class="im-btn-ghost p-1 text-danger task-delete" title="Delete task"><i class="bi bi-trash3"></i></button>
        </div>
      </div>
    `;

    card.querySelector(".task-toggle").addEventListener("change", async (e) => {
      await apiFetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: e.target.checked ? "completed" : "pending" }),
      });
      await loadTasks();
    });
    card.querySelector(".task-edit").addEventListener("click", () => openEditTaskModal(task));
    card.querySelector(".task-delete").addEventListener("click", async () => {
      await apiFetch(`/api/tasks/${task.id}`, { method: "DELETE" });
      await loadTasks();
    });
    return card;
  }

  function renderDrawerTasks() {
    const pendingCount = state.tasks.filter((t) => t.status === "pending").length;
    els.pendingTaskCount.textContent = pendingCount;
    if (els.navPendingTasksBadge) els.navPendingTasksBadge.textContent = pendingCount;

    const filtered = state.tasks.filter((t) =>
      state.taskFilter === "all" ? true : t.status === state.taskFilter
    );
    if (!filtered.length) {
      els.taskList.innerHTML =
        '<div class="text-secondary small text-center py-3">No tasks match filter.</div>';
      return;
    }
    els.taskList.innerHTML = "";
    filtered.forEach((task) => els.taskList.appendChild(createTaskCardElement(task, { showDescription: false })));
  }

  function renderFullTasksView() {
    if (!els.fullTaskList) return;
    const q = state.searchQuery;
    const now = Date.now();
    const filtered = state.tasks.filter((t) => {
      if (q && !t.title.toLowerCase().includes(q) && !(t.description || "").toLowerCase().includes(q)) {
        return false;
      }
      if (state.fullTaskFilter === "pending") return t.status === "pending";
      if (state.fullTaskFilter === "completed") return t.status === "completed";
      if (state.fullTaskFilter === "overdue") {
        return t.status === "pending" && t.due_date && new Date(t.due_date).getTime() <= now;
      }
      return true;
    });

    if (!filtered.length) {
      els.fullTaskList.innerHTML =
        '<div class="im-card p-4 text-center text-secondary small">No tasks match your current filter.</div>';
      return;
    }
    els.fullTaskList.innerHTML = "";
    filtered.forEach((task) => els.fullTaskList.appendChild(createTaskCardElement(task, { showDescription: true })));
  }

  if (els.addTaskForm) {
    els.addTaskForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = els.taskTitleInput.value.trim();
      if (!title) return;
      const dueRaw = els.taskDueDateInput.value;
      const res = await apiFetch("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title,
          priority: els.taskPriorityInput.value,
          due_date: dueRaw ? new Date(dueRaw).toISOString() : null,
        }),
      });
      if (res.ok) {
        els.taskTitleInput.value = "";
        els.taskDueDateInput.value = "";
        await loadTasks();
      }
    });
  }

  if (els.addTaskViewForm) {
    els.addTaskViewForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = els.viewTaskTitle.value.trim();
      if (!title) return;
      const dueRaw = els.viewTaskDue.value;
      const res = await apiFetch("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title,
          description: els.viewTaskDesc.value.trim() || null,
          priority: els.viewTaskPriority.value,
          due_date: dueRaw ? new Date(dueRaw).toISOString() : null,
        }),
      });
      if (res.ok) {
        els.viewTaskTitle.value = "";
        els.viewTaskDesc.value = "";
        els.viewTaskDue.value = "";
        await loadTasks();
      }
    });
  }

  els.taskFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.taskFilter = btn.dataset.filter;
      els.taskFilterBtns.forEach((b) => b.classList.toggle("active", b === btn));
      renderDrawerTasks();
    });
  });

  els.fullTaskFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.fullTaskFilter = btn.dataset.filter;
      els.fullTaskFilterBtns.forEach((b) => b.classList.toggle("active", b === btn));
      renderFullTasksView();
    });
  });

  // =========================================================================
  // Dashboard, Scheduler, Calendar, Reminders & Analytics Renderers
  // =========================================================================
  function renderDashboardView() {
    if (!els.dashWelcomeTitle) return;
    const name = state.user ? (state.user.full_name || state.user.username) : "there";
    els.dashWelcomeTitle.textContent = `Welcome back, ${name}`;

    const now = Date.now();
    const todayKey = toDateKey(new Date());
    const pending = state.tasks.filter((t) => t.status === "pending");
    const completed = state.tasks.filter((t) => t.status === "completed");
    const overdue = pending.filter((t) => t.due_date && new Date(t.due_date).getTime() <= now);
    const todayScheduled = state.tasks.filter((t) => t.due_date && toDateKey(t.due_date) === todayKey);

    els.dashScheduledCount.textContent = todayScheduled.length;
    els.dashPendingCount.textContent = pending.length;
    els.dashCompletedCount.textContent = completed.length;
    els.dashOverdueCount.textContent = overdue.length;

    const total = state.tasks.length;
    const pct = total ? Math.round((completed.length / total) * 100) : 0;
    els.dashCompletionPct.textContent = `${pct}%`;
    els.dashProductivityBar.style.width = `${pct}%`;
    els.dashProductivitySummary.textContent = total
      ? `${completed.length} of ${total} tasks completed · ${state.documents.length} study note(s) indexed.`
      : "No tasks added yet. Add a task or ask IntelliMate AI to schedule one.";

    const schedulePool = pending
      .filter((t) => t.due_date)
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date))
      .slice(0, 5);
    els.dashTodaySchedule.innerHTML = "";
    if (!schedulePool.length) {
      els.dashTodaySchedule.innerHTML =
        '<div class="text-secondary small py-2">No scheduled deadlines yet.</div>';
    } else {
      schedulePool.forEach((t) =>
        els.dashTodaySchedule.appendChild(createTaskCardElement(t, { showDescription: false }))
      );
    }

    const remindersPool = [...overdue, ...schedulePool.filter((t) => !overdue.includes(t))].slice(0, 4);
    els.dashRemindersList.innerHTML = "";
    if (!remindersPool.length) {
      els.dashRemindersList.innerHTML =
        '<div class="text-secondary small py-2">No active reminders.</div>';
    } else {
      remindersPool.forEach((t) =>
        els.dashRemindersList.appendChild(createTaskCardElement(t, { showDescription: false }))
      );
    }
  }

  function renderSchedulerView() {
    if (!els.schedulerTimeline) return;
    const scheduled = state.tasks
      .filter((t) => t.due_date)
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
    const unscheduled = state.tasks.filter((t) => !t.due_date);

    els.schedulerTimeline.innerHTML = "";
    if (!scheduled.length) {
      els.schedulerTimeline.innerHTML =
        '<div class="text-secondary small py-3">No scheduled activities yet. Click "Schedule Activity" to add one.</div>';
    } else {
      scheduled.forEach((t) => els.schedulerTimeline.appendChild(createTaskCardElement(t)));
    }

    els.schedulerUnscheduledList.innerHTML = "";
    if (!unscheduled.length) {
      els.schedulerUnscheduledList.innerHTML =
        '<div class="text-secondary small py-2">All tasks have scheduled times.</div>';
    } else {
      unscheduled.slice(0, 6).forEach((t) =>
        els.schedulerUnscheduledList.appendChild(createTaskCardElement(t, { showDescription: false }))
      );
    }
  }

  if (els.schedulerQuickAddBtn) {
    els.schedulerQuickAddBtn.addEventListener("click", () => {
      switchView("tasks");
      els.viewTaskDue.focus();
    });
  }

  // Calendar (Daily, Weekly, Monthly)
  function renderCalendarView() {
    if (!els.calendarContainer) return;
    const anchor = new Date(state.calendarAnchor);
    const todayKey = toDateKey(new Date());
    const tasksByDate = new Map();
    state.tasks.forEach((t) => {
      if (!t.due_date) return;
      const key = toDateKey(t.due_date);
      if (!tasksByDate.has(key)) tasksByDate.set(key, []);
      tasksByDate.get(key).push(t);
    });

    if (state.calendarMode === "monthly") {
      const year = anchor.getFullYear();
      const month = anchor.getMonth();
      els.calendarRangeLabel.textContent = anchor.toLocaleDateString([], { month: "long", year: "numeric" });
      const firstDay = new Date(year, month, 1);
      const startOffset = firstDay.getDay();
      const startDate = new Date(year, month, 1 - startOffset);

      let html = '<div class="calendar-grid mb-1">';
      ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((w) => {
        html += `<div class="calendar-weekday">${w}</div>`;
      });
      html += "</div><div class='calendar-grid'>";

      for (let i = 0; i < 42; i++) {
        const cellDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
        const key = toDateKey(cellDate);
        const isCurrentMonth = cellDate.getMonth() === month;
        const dayTasks = tasksByDate.get(key) || [];
        const pills = dayTasks.slice(0, 2).map((t) => {
          const sem = getTaskSemanticState(t);
          return `<div class="cal-event-pill cal-event-${sem}">${escapeHtml(t.title)}</div>`;
        }).join("");
        const extra = dayTasks.length > 2 ? `<div class="im-mono text-secondary mt-1" style="font-size:10px;">+${dayTasks.length - 2} more</div>` : "";

        html += `
          <div class="calendar-cell ${key === todayKey ? "today" : ""} ${key === state.selectedDateKey ? "selected" : ""} ${!isCurrentMonth ? "muted-day" : ""}" data-datekey="${key}">
            <div class="d-flex justify-content-between align-items-center">
              <span class="im-mono small">${cellDate.getDate()}</span>
            </div>
            ${pills}${extra}
          </div>
        `;
      }
      html += "</div>";
      els.calendarContainer.innerHTML = html;
    } else if (state.calendarMode === "weekly") {
      const startOfWeek = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
      const endOfWeek = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + 6);
      els.calendarRangeLabel.textContent = `${startOfWeek.toLocaleDateString([], { month: "short", day: "numeric" })} – ${endOfWeek.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}`;

      let html = "<div class='calendar-grid'>";
      for (let i = 0; i < 7; i++) {
        const d = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + i);
        const key = toDateKey(d);
        const dayTasks = tasksByDate.get(key) || [];
        const pills = dayTasks.map((t) => {
          const sem = getTaskSemanticState(t);
          return `<div class="cal-event-pill cal-event-${sem}">${escapeHtml(t.title)}</div>`;
        }).join("");
        html += `
          <div class="calendar-cell ${key === todayKey ? "today" : ""} ${key === state.selectedDateKey ? "selected" : ""}" style="min-height: 220px;" data-datekey="${key}">
            <div class="im-mono small mb-2">${d.toLocaleDateString([], { weekday: "short", day: "numeric" })}</div>
            ${pills || '<div class="text-secondary" style="font-size: 11px;">Open</div>'}
          </div>
        `;
      }
      html += "</div>";
      els.calendarContainer.innerHTML = html;
    } else {
      const key = toDateKey(anchor);
      state.selectedDateKey = key;
      els.calendarRangeLabel.textContent = anchor.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" });
      const dayTasks = tasksByDate.get(key) || [];
      els.calendarContainer.innerHTML = dayTasks.length
        ? ""
        : '<div class="text-secondary small py-4 text-center">No scheduled tasks for this day.</div>';
      dayTasks.forEach((t) => els.calendarContainer.appendChild(createTaskCardElement(t)));
    }

    els.calendarContainer.querySelectorAll("[data-datekey]").forEach((cell) => {
      cell.addEventListener("click", () => {
        state.selectedDateKey = cell.dataset.datekey;
        renderCalendarView();
      });
    });

    // Selected Day Agenda Panel
    els.calendarSelectedDayLabel.textContent = `Agenda · ${state.selectedDateKey}`;
    const selectedTasks = tasksByDate.get(state.selectedDateKey) || [];
    els.calendarSelectedAgenda.innerHTML = "";
    if (!selectedTasks.length) {
      els.calendarSelectedAgenda.innerHTML =
        '<div class="text-secondary small py-2">No tasks scheduled on this date.</div>';
    } else {
      selectedTasks.forEach((t) => els.calendarSelectedAgenda.appendChild(createTaskCardElement(t)));
    }
  }

  els.calModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.calendarMode = btn.dataset.calmode;
      els.calModeBtns.forEach((b) => b.classList.toggle("active", b === btn));
      renderCalendarView();
    });
  });

  function shiftCalendar(dir) {
    const d = state.calendarAnchor;
    if (state.calendarMode === "monthly") state.calendarAnchor = new Date(d.getFullYear(), d.getMonth() + dir, 1);
    else if (state.calendarMode === "weekly") state.calendarAnchor = new Date(d.getFullYear(), d.getMonth(), d.getDate() + dir * 7);
    else state.calendarAnchor = new Date(d.getFullYear(), d.getMonth(), d.getDate() + dir);
    renderCalendarView();
  }

  if (els.calPrevBtn) els.calPrevBtn.addEventListener("click", () => shiftCalendar(-1));
  if (els.calNextBtn) els.calNextBtn.addEventListener("click", () => shiftCalendar(1));
  if (els.calTodayBtn) {
    els.calTodayBtn.addEventListener("click", () => {
      state.calendarAnchor = new Date();
      state.selectedDateKey = toDateKey(new Date());
      renderCalendarView();
    });
  }
  if (els.calAddForDayBtn) {
    els.calAddForDayBtn.addEventListener("click", () => {
      switchView("tasks");
      els.viewTaskDue.value = `${state.selectedDateKey}T09:00`;
      els.viewTaskTitle.focus();
    });
  }

  function renderRemindersView() {
    if (!els.remindersOverdueList) return;
    const now = Date.now();
    const overdue = state.tasks.filter((t) => t.status === "pending" && t.due_date && new Date(t.due_date).getTime() <= now);
    const upcoming = state.tasks
      .filter((t) => t.status === "pending" && t.due_date && new Date(t.due_date).getTime() > now)
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date));

    els.remindersOverdueList.innerHTML = "";
    if (!overdue.length) {
      els.remindersOverdueList.innerHTML = '<div class="text-secondary small py-2">No overdue alarms.</div>';
    } else {
      overdue.forEach((t) => els.remindersOverdueList.appendChild(createTaskCardElement(t)));
    }

    els.remindersUpcomingList.innerHTML = "";
    if (!upcoming.length) {
      els.remindersUpcomingList.innerHTML = '<div class="text-secondary small py-2">No upcoming reminders scheduled.</div>';
    } else {
      upcoming.forEach((t) => els.remindersUpcomingList.appendChild(createTaskCardElement(t)));
    }
  }

  function renderAnalyticsView() {
    if (!els.analyticsDonutWrap) return;
    const total = state.tasks.length;
    const completed = state.tasks.filter((t) => t.status === "completed").length;
    const pct = total ? Math.round((completed / total) * 100) : 0;
    const radius = 54;
    const circ = 2 * Math.PI * radius;
    const offset = circ - (pct / 100) * circ;

    els.analyticsDonutWrap.innerHTML = `
      <svg width="144" height="144" viewBox="0 0 144 144">
        <circle cx="72" cy="72" r="${radius}" fill="none" stroke="var(--im-border)" stroke-width="12" />
        <circle cx="72" cy="72" r="${radius}" fill="none" stroke="url(#imAnalyticsGrad)" stroke-width="12"
          stroke-dasharray="${circ}" stroke-dashoffset="${offset}" stroke-linecap="round"
          transform="rotate(-90 72 72)" />
        <defs>
          <linearGradient id="imAnalyticsGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#7C3AED" />
            <stop offset="100%" stop-color="#22D3EE" />
          </linearGradient>
        </defs>
        <text x="72" y="76" text-anchor="middle" fill="var(--im-text-primary)" font-size="22" font-weight="700">${pct}%</text>
      </svg>
    `;
    els.analyticsCompletionCaption.textContent = `${completed} completed out of ${total} total tasks.`;

    const counts = {
      high: state.tasks.filter((t) => t.priority === "high").length,
      medium: state.tasks.filter((t) => t.priority === "medium").length,
      low: state.tasks.filter((t) => t.priority === "low").length,
    };
    const barRow = (label, count, color) => {
      const p = total ? Math.round((count / total) * 100) : 0;
      return `
        <div>
          <div class="d-flex justify-content-between small mb-1">
            <span>${label}</span><span class="im-mono text-secondary">${count} (${p}%)</span>
          </div>
          <div class="progress" style="height: 8px; background: var(--im-bg-main);">
            <div class="progress-bar" style="width: ${p}%; background-color: ${color};"></div>
          </div>
        </div>
      `;
    };
    els.analyticsPriorityBars.innerHTML =
      barRow("High Priority", counts.high, "#EF4444") +
      barRow("Medium Priority", counts.medium, "#F59E0B") +
      barRow("Low Priority", counts.low, "#22D3EE");

    els.analyticsKnowledgeMetrics.innerHTML = `
      <div class="task-row d-flex justify-content-between align-items-center">
        <span class="small">AI Conversations</span>
        <span class="im-mono fw-semibold" style="color: #22D3EE;">${state.conversations.length}</span>
      </div>
      <div class="task-row d-flex justify-content-between align-items-center">
        <span class="small">Indexed Study Notes</span>
        <span class="im-mono fw-semibold" style="color: #7C3AED;">${state.documents.length}</span>
      </div>
      <div class="task-row d-flex justify-content-between align-items-center">
        <span class="small">Pending Tasks</span>
        <span class="im-mono fw-semibold" style="color: #F59E0B;">${state.tasks.filter((t) => t.status === "pending").length}</span>
      </div>
      <div class="task-row d-flex justify-content-between align-items-center">
        <span class="small">Completed Tasks</span>
        <span class="im-mono fw-semibold" style="color: #22C55E;">${completed}</span>
      </div>
    `;
  }

  function renderAllViews() {
    renderDrawerTasks();
    renderFullTasksView();
    renderDashboardView();
    renderSchedulerView();
    renderCalendarView();
    renderRemindersView();
    renderAnalyticsView();
    renderConversationList();
    renderDocuments();
  }

  // =========================================================================
  // Profile & Study Notes (RAG-Lite)
  // =========================================================================
  async function loadProfile() {
    const res = await apiFetch("/api/auth/me");
    if (!res.ok) return;
    state.user = await res.json();
    const display = state.user.full_name || state.user.username;
    els.userDisplayName.textContent = display;
    els.userEmail.textContent = state.user.email;
    const initials = display
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join("");
    els.userAvatar.textContent = initials || "U";
    if (els.settingsProfileInfo) {
      els.settingsProfileInfo.innerHTML = `
        <div class="mb-1"><strong class="text-body">Name:</strong> ${escapeHtml(display)}</div>
        <div class="mb-1"><strong class="text-body">Username:</strong> ${escapeHtml(state.user.username)}</div>
        <div><strong class="text-body">Email:</strong> ${escapeHtml(state.user.email)}</div>
      `;
    }
    renderDashboardView();
  }

  els.logoutBtn.addEventListener("click", () => {
    endVoiceCall();
    stopSpeaking();
    stopAlarmLoop();
    localStorage.removeItem(TOKEN_KEY);
    window.location.href = loginUrl;
  });

  async function loadDocuments() {
    const res = await apiFetch("/api/documents");
    if (!res.ok) return;
    state.documents = await res.json();

    const existingIds = new Set(state.documents.map((d) => d.id));
    for (const id of Array.from(state.selectedDocIds)) {
      if (!existingIds.has(id)) state.selectedDocIds.delete(id);
    }
    if (state.selectedDocIds.size === 0 && state.documents.length > 0) {
      state.documents.forEach((d) => state.selectedDocIds.add(d.id));
    }
    renderDocuments();
    renderDashboardView();
    renderAnalyticsView();
  }

  function updateActiveDocsBadge() {
    const count = state.selectedDocIds.size;
    els.activeDocsCount.textContent = count;
    els.activeDocsBadge.classList.toggle("d-none", count === 0);
  }

  function showDocumentStudyPoints(doc, { openModal = true } = {}) {
    const content =
      doc.summary ||
      `### Detailed Study Explanation: \`${doc.filename}\`\n\nNo simplified explanation stored yet. Ask a question or switch to **Quiz** mode to study this file.`;

    state.activeDetailDoc = doc;
    if (openModal && docDetailModal && els.docDetailBody && els.docDetailTitle) {
      els.docDetailTitle.textContent = `Detailed Study Guide · ${doc.filename}`;
      els.docDetailBody.innerHTML = "";
      els.docDetailBody.appendChild(renderMarkdownSafe(content));
      docDetailModal.show();
    }

    switchView("chat");
    appendMessageRow({
      role: "assistant",
      content,
      intent: "study_notes",
      confidence: 1.0,
      ragSources: [{ filename: doc.filename }],
    });
    if (isMobile()) closeMobilePanels();
  }

  if (els.docDetailSpeakBtn) {
    els.docDetailSpeakBtn.addEventListener("click", () => {
      if (state.activeDetailDoc?.summary) {
        toggleSpeak(state.activeDetailDoc.summary, els.docDetailSpeakBtn);
      }
    });
  }

  if (els.docDetailQuizBtn) {
    els.docDetailQuizBtn.addEventListener("click", () => {
      const doc = state.activeDetailDoc;
      if (docDetailModal) docDetailModal.hide();
      if (doc) {
        state.selectedDocIds.clear();
        state.selectedDocIds.add(doc.id);
        renderDocuments();
        setActiveMode("quiz_mode");
        sendMessage(`Generate 5 practice quiz questions from ${doc.filename}`);
      }
    });
  }

  function renderDocuments() {
    els.docCountBadge.textContent = state.documents.length;
    updateActiveDocsBadge();

    const q = state.searchQuery;
    const filtered = q
      ? state.documents.filter((d) => d.filename.toLowerCase().includes(q))
      : state.documents;

    if (!filtered.length) {
      els.documentList.innerHTML =
        '<div class="text-secondary small text-center py-3">No study notes uploaded.</div>';
      return;
    }

    els.documentList.innerHTML = "";
    filtered.forEach((doc) => {
      const card = document.createElement("div");
      card.className = "task-row";
      const checked = state.selectedDocIds.has(doc.id);

      card.innerHTML = `
        <div class="d-flex align-items-start gap-2">
          <input type="checkbox" class="form-check-input mt-1 flex-shrink-0 doc-select" ${checked ? "checked" : ""} />
          <div class="flex-grow-1 min-width-0">
            <div class="small fw-medium text-truncate" title="${escapeHtml(doc.filename)}">${escapeHtml(doc.filename)}</div>
            <div class="im-mono text-secondary" style="font-size: 11px;">
              ${escapeHtml(doc.file_type.toUpperCase())} · ${doc.chunk_count} chunks
            </div>
          </div>
          <button type="button" class="im-btn-ghost p-1 doc-points" title="View simplified study points" style="color: #22D3EE;">
            <i class="bi bi-list-ul"></i>
          </button>
          <button type="button" class="im-btn-ghost p-1 text-danger doc-delete" title="Delete document">
            <i class="bi bi-trash3"></i>
          </button>
        </div>
      `;

      card.querySelector(".doc-select").addEventListener("change", (e) => {
        if (e.target.checked) state.selectedDocIds.add(doc.id);
        else state.selectedDocIds.delete(doc.id);
        updateActiveDocsBadge();
      });
      card.querySelector(".doc-points").addEventListener("click", () => showDocumentStudyPoints(doc));
      card.querySelector(".doc-delete").addEventListener("click", async () => {
        await apiFetch(`/api/documents/${doc.id}`, { method: "DELETE" });
        state.selectedDocIds.delete(doc.id);
        await loadDocuments();
      });

      els.documentList.appendChild(card);
    });
  }

  els.selectAllDocsBtn.addEventListener("click", () => {
    state.documents.forEach((d) => state.selectedDocIds.add(d.id));
    renderDocuments();
  });

  async function uploadStudyFile(file) {
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    showUploadStatus(`Simplifying & indexing "${file.name}"...`, "info");

    try {
      const res = await apiFetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = Array.isArray(data.detail)
          ? data.detail.map((e) => e.msg || "Invalid input").join(" | ")
          : (data.detail || "Upload failed.");
        showUploadStatus(errMsg, "danger");
        return;
      }
      els.docUploadInput.value = "";
      state.selectedDocIds.add(data.id);
      showUploadStatus(`Simplified & indexed "${data.filename}" (${data.chunk_count} chunks).`, "success");
      await loadDocuments();
      if (data.summary) showDocumentStudyPoints(data);
    } catch {
      showUploadStatus("Network error during upload.", "danger");
    }
  }

  els.docDropzone.addEventListener("click", () => els.docUploadInput.click());
  els.docDropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      els.docUploadInput.click();
    }
  });
  els.docUploadInput.addEventListener("change", () => {
    if (els.docUploadInput.files[0]) uploadStudyFile(els.docUploadInput.files[0]);
  });
  els.docDropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.docDropzone.classList.add("drag-over");
  });
  els.docDropzone.addEventListener("dragleave", () => {
    els.docDropzone.classList.remove("drag-over");
  });
  els.docDropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.docDropzone.classList.remove("drag-over");
    const file = e.dataTransfer?.files?.[0];
    if (file) uploadStudyFile(file);
  });

  function showUploadStatus(message, type) {
    els.uploadStatus.className = `small mb-3 text-${type}`;
    els.uploadStatus.textContent = message;
    els.uploadStatus.classList.remove("d-none");
  }

  function initConnectionSettings() {
    if (!rt) return;
    const info = rt.getModeInfo();
    const llm = rt.getLlmConfig();
    if (els.runtimeModeBadge) els.runtimeModeBadge.textContent = info.label;
    if (els.settingsBackendUrl) els.settingsBackendUrl.value = info.backendUrl || "";
    if (els.settingsLlmBaseUrl) els.settingsLlmBaseUrl.value = llm.baseUrl || "https://api.openai.com/v1";
    if (els.settingsLlmModel) els.settingsLlmModel.value = llm.model || "gpt-4o-mini";
    if (els.settingsLlmApiKey) els.settingsLlmApiKey.value = llm.apiKey || "";

    if (els.connectionSettingsForm) {
      els.connectionSettingsForm.addEventListener("submit", (e) => {
        e.preventDefault();
        rt.saveConnectionSettings({
          backendUrl: els.settingsBackendUrl?.value || "",
          llmBaseUrl: els.settingsLlmBaseUrl?.value || "",
          llmModel: els.settingsLlmModel?.value || "",
          llmApiKey: els.settingsLlmApiKey?.value || "",
        });
        const updated = rt.getModeInfo();
        if (els.runtimeModeBadge) els.runtimeModeBadge.textContent = updated.label;
        if (els.connectionSaveStatus) {
          els.connectionSaveStatus.className = "small text-success";
          els.connectionSaveStatus.textContent = "Saved! Reloading workspace if backend changed...";
          els.connectionSaveStatus.classList.remove("d-none");
        }
        if (updated.backendUrl !== info.backendUrl) {
          setTimeout(() => window.location.reload(), 600);
        }
      });
    }

    if (els.resetDemoDataBtn) {
      els.resetDemoDataBtn.addEventListener("click", async () => {
        rt.resetDemoData();
        await Promise.all([loadConversations(), loadTasks(), loadDocuments()]);
        if (els.connectionSaveStatus) {
          els.connectionSaveStatus.className = "small text-info";
          els.connectionSaveStatus.textContent = "Local demo tasks, notes, and chat reset.";
          els.connectionSaveStatus.classList.remove("d-none");
        }
      });
    }
  }

  // Bootstrap initial workspace
  (async function init() {
    initConnectionSettings();
    if (window.innerWidth < 1360 && !isMobile()) {
      els.rightDrawer.classList.add("collapsed");
    }
    await Promise.all([loadProfile(), loadConversations(), loadTasks(), loadDocuments()]);
    setInterval(checkTaskAlarms, 2000);
  })();
})();
