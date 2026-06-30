const API_BASE = import.meta.env.VITE_API_URL || (window.location.hostname === 'localhost' ? 'http://localhost:8080' : '');

const MOCK_MODE = false; // Set to true to bypass backend and preview dashboard locally

// --- MOCK DATABASE INIT ---
if (MOCK_MODE) {
  if (!localStorage.getItem('sotera_mock_tasks')) {
    const initialTasks = [
      {
        id: "task-1",
        title: "Vibe2Ship Hackathon Submission",
        description: "Prepare and package Sotera for final presentation and code review.",
        status: "IN_PROGRESS",
        priority: "CRITICAL",
        deadline: new Date(Date.now() + 86400000 * 2).toISOString(),
        createdAt: new Date().toISOString()
      },
      {
        id: "task-2",
        title: "Integrate Voice Recognition",
        description: "Add Web Speech API for voice-activated task management.",
        status: "PENDING",
        priority: "HIGH",
        deadline: new Date(Date.now() + 86400000 * 5).toISOString(),
        createdAt: new Date().toISOString()
      },
      {
        id: "task-3",
        title: "Configure Cloud Run Deployment",
        description: "Deploy Spring Boot backend and React frontend to GCP using Cloud Build.",
        status: "DONE",
        priority: "MEDIUM",
        deadline: new Date(Date.now() - 86400000).toISOString(),
        createdAt: new Date(Date.now() - 86400000 * 3).toISOString()
      }
    ];
    localStorage.setItem('sotera_mock_tasks', JSON.stringify(initialTasks));
  }

  if (!localStorage.getItem('sotera_mock_subtasks')) {
    const initialSubtasks = {
      "task-1": [
        { id: "sub-1-1", title: "Complete design overhaul to yellow neon", durationMinutes: 60, status: "DONE", priority: "CRITICAL" },
        { id: "sub-1-2", title: "Clean all codebase references to Sotera", durationMinutes: 45, status: "DONE", priority: "HIGH" },
        { id: "sub-1-3", title: "Record presentation video", durationMinutes: 90, status: "PENDING", priority: "MEDIUM" }
      ],
      "task-2": [
        { id: "sub-2-1", title: "Initialize Web Speech API listeners", durationMinutes: 30, status: "PENDING", priority: "HIGH" },
        { id: "sub-2-2", title: "Parse voice commands with Gemini prompt", durationMinutes: 120, status: "PENDING", priority: "MEDIUM" }
      ],
      "task-3": [
        { id: "sub-3-1", title: "Set up GCP service accounts", durationMinutes: 40, status: "DONE", priority: "MEDIUM" },
        { id: "sub-3-2", title: "Verify Cloud Build YAML settings", durationMinutes: 20, status: "DONE", priority: "LOW" }
      ]
    };
    localStorage.setItem('sotera_mock_subtasks', JSON.stringify(initialSubtasks));
  }

  if (!localStorage.getItem('sotera_mock_preferences')) {
    const prefs = {
      emailNudges: true,
      inAppNudges: true,
      nudge24h: true,
      nudge6h: true,
      nudge1h: true,
      timezone: "Asia/Kolkata",
      workStartHour: 9,
      workEndHour: 18
    };
    localStorage.setItem('sotera_mock_preferences', JSON.stringify(prefs));
  }

  if (!localStorage.getItem('sotera_mock_notifications')) {
    const notifications = [
      { id: "notif-1", title: "Deadline Approaching", message: "Task 'Vibe2Ship Hackathon Submission' is due in 48 hours.", read: false, createdAt: new Date().toISOString() },
      { id: "notif-2", title: "Calendar Synced", message: "Sotera successfully synced 2 events to Google Calendar.", read: true, createdAt: new Date(Date.now() - 3600000).toISOString() }
    ];
    localStorage.setItem('sotera_mock_notifications', JSON.stringify(notifications));
  }

  if (!localStorage.getItem('sotera_mock_panic_sessions')) {
    const sessions = [
      { id: "panic-1", title: "Database Crash Mitigation", status: "PLAN_READY", parentTaskId: "task-3", rawInput: "DB down, need immediate recovery plan" }
    ];
    localStorage.setItem('sotera_mock_panic_sessions', JSON.stringify(sessions));
  }
}

// --- helper getters/setters for mock ---
const getMockTasks = () => JSON.parse(localStorage.getItem('sotera_mock_tasks') || '[]');
const setMockTasks = (tasks) => localStorage.setItem('sotera_mock_tasks', JSON.stringify(tasks));
const getMockSubtasks = () => JSON.parse(localStorage.getItem('sotera_mock_subtasks') || '{}');
const setMockSubtasks = (subtasks) => localStorage.setItem('sotera_mock_subtasks', JSON.stringify(subtasks));
const getMockNotifications = () => JSON.parse(localStorage.getItem('sotera_mock_notifications') || '[]');
const setMockNotifications = (notifs) => localStorage.setItem('sotera_mock_notifications', JSON.stringify(notifs));
const getMockPanicSessions = () => JSON.parse(localStorage.getItem('sotera_mock_panic_sessions') || '[]');
const setMockPanicSessions = (sessions) => localStorage.setItem('sotera_mock_panic_sessions', JSON.stringify(sessions));

function getCookie(name) {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop().split(';').shift();
  return null;
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  
  options.credentials = 'include';
  
  if (options.body && typeof options.body === 'object') {
    options.body = JSON.stringify(options.body);
    options.headers = {
      ...options.headers,
      'Content-Type': 'application/json',
    };
  }

  const method = options.method || 'GET';
  const isSafeMethod = /^(GET|HEAD|OPTIONS|TRACE)$/i.test(method);
  if (!isSafeMethod) {
    const csrfToken = getCookie('XSRF-TOKEN');
    if (csrfToken) {
      options.headers = {
        ...options.headers,
        'X-XSRF-TOKEN': csrfToken,
      };
    }
  }

  const response = await fetch(url, options);

  if (response.status === 401 || response.status === 410) {
    if (window.location.pathname !== '/') {
      window.location.href = '/';
    }
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `HTTP error! status: ${response.status}`);
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  return await response.text();
}

export const api = {
  // Generic request methods
  get: (path) => request(path, { method: 'GET' }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  post: (path, body) => request(path, { method: 'POST', body }),
  delete: (path) => request(path, { method: 'DELETE' }),

  // Auth
  getMe: async () => {
    if (MOCK_MODE) {
      return {
        uid: "mock-user-id",
        email: "commander@sotera.ai",
        displayName: "Commander",
        onboarded: true,
        preferences: JSON.parse(localStorage.getItem('sotera_mock_preferences') || '{}')
      };
    }
    return request('/api/auth/me');
  },
  logout: async () => {
    if (MOCK_MODE) {
      return true;
    }
    return request('/api/auth/logout', { method: 'POST' });
  },
  loginUrl: MOCK_MODE ? "/dashboard" : `${API_BASE}/oauth2/authorization/google`,
  logoutUrl: MOCK_MODE ? "/" : `${API_BASE}/api/auth/logout`,

  // Tasks
  getTasks: async () => {
    if (MOCK_MODE) return getMockTasks();
    return request('/api/tasks');
  },
  createTask: async (task) => {
    if (MOCK_MODE) {
      const tasks = getMockTasks();
      const newTask = {
        id: "task-" + Date.now(),
        title: task.title,
        description: task.description || "",
        status: "PENDING",
        priority: "MEDIUM",
        deadline: task.deadline,
        createdAt: new Date().toISOString()
      };
      tasks.push(newTask);
      setMockTasks(tasks);

      // Create dummy subtasks
      const subtasksMap = getMockSubtasks();
      subtasksMap[newTask.id] = [
        { id: "sub-" + Date.now() + "-1", title: "Analyze requirement specifications", durationMinutes: 30, status: "PENDING", priority: "HIGH" },
        { id: "sub-" + Date.now() + "-2", title: "Develop core implementation draft", durationMinutes: 60, status: "PENDING", priority: "MEDIUM" },
        { id: "sub-" + Date.now() + "-3", title: "Run verification checks", durationMinutes: 15, status: "PENDING", priority: "LOW" }
      ];
      setMockSubtasks(subtasksMap);

      return { ...newTask, sessionId: "mock-session-" + Date.now() };
    }
    return request('/api/tasks', { method: 'POST', body: task });
  },
  getTask: async (id) => {
    if (MOCK_MODE) {
      const task = getMockTasks().find(t => t.id === id);
      if (!task) throw new Error("Task not found");
      return task;
    }
    return request(`/api/tasks/${id}`);
  },
  updateTask: async (id, task) => {
    if (MOCK_MODE) {
      const tasks = getMockTasks();
      const idx = tasks.findIndex(t => t.id === id);
      if (idx !== -1) {
        tasks[idx] = { ...tasks[idx], ...task };
        setMockTasks(tasks);
        return tasks[idx];
      }
      throw new Error("Task not found");
    }
    return request(`/api/tasks/${id}`, { method: 'PUT', body: task });
  },
  deleteTask: async (id) => {
    if (MOCK_MODE) {
      const tasks = getMockTasks().filter(t => t.id !== id);
      setMockTasks(tasks);
      const subtasks = getMockSubtasks();
      delete subtasks[id];
      setMockSubtasks(subtasks);
      return true;
    }
    return request(`/api/tasks/${id}`, { method: 'DELETE' });
  },
  confirmTask: async (id) => {
    if (MOCK_MODE) {
      const tasks = getMockTasks();
      const idx = tasks.findIndex(t => t.id === id);
      if (idx !== -1) {
        tasks[idx].status = "IN_PROGRESS";
        setMockTasks(tasks);
        return tasks[idx];
      }
      throw new Error("Task not found");
    }
    return request(`/api/tasks/${id}/confirm`, { method: 'POST' });
  },
  reprioritizeTask: async (id) => {
    if (MOCK_MODE) {
      const subtasks = getMockSubtasks();
      if (subtasks[id]) {
        subtasks[id] = subtasks[id].map(s => ({ ...s, priority: "HIGH" }));
        setMockSubtasks(subtasks);
      }
      return true;
    }
    return request(`/api/tasks/${id}/reprioritize`, { method: 'POST' });
  },
  getSubtasks: async (id) => {
    if (MOCK_MODE) {
      return getMockSubtasks()[id] || [];
    }
    return request(`/api/tasks/${id}/subtasks`);
  },
  toggleSubtask: async (taskId, subtaskId, status) => {
    if (MOCK_MODE) {
      const subtasksMap = getMockSubtasks();
      if (subtasksMap[taskId]) {
        const idx = subtasksMap[taskId].findIndex(s => s.id === subtaskId);
        if (idx !== -1) {
          subtasksMap[taskId][idx].status = status;
          setMockSubtasks(subtasksMap);
          
          // Re-calculate task status based on subtasks
          const tasks = getMockTasks();
          const tIdx = tasks.findIndex(t => t.id === taskId);
          if (tIdx !== -1) {
            const allDone = subtasksMap[taskId].every(s => s.status === 'DONE');
            tasks[tIdx].status = allDone ? 'DONE' : 'IN_PROGRESS';
            setMockTasks(tasks);
          }
          return subtasksMap[taskId][idx];
        }
      }
      throw new Error("Subtask not found");
    }
    return request(`/api/tasks/${taskId}/subtasks/${subtaskId}`, { 
      method: 'PUT', 
      body: { status } 
    });
  },
  updateSubtaskDetails: async (taskId, subtaskId, updates) => {
    if (MOCK_MODE) {
      const subtasksMap = getMockSubtasks();
      if (subtasksMap[taskId]) {
        const idx = subtasksMap[taskId].findIndex(s => s.id === subtaskId);
        if (idx !== -1) {
          subtasksMap[taskId][idx] = { ...subtasksMap[taskId][idx], ...updates };
          setMockSubtasks(subtasksMap);
          return subtasksMap[taskId][idx];
        }
      }
      throw new Error("Subtask not found");
    }
    return request(`/api/tasks/${taskId}/subtasks/${subtaskId}`, {
      method: 'PUT',
      body: updates
    });
  },
  syncCalendar: async (taskId) => {
    if (MOCK_MODE) return { status: "success", syncedEvents: 3 };
    return request(`/api/tasks/${taskId}/sync-calendar`, { method: 'POST' });
  },
  createSubtask: async (taskId, subtask) => {
    if (MOCK_MODE) {
      const subtasksMap = getMockSubtasks();
      if (!subtasksMap[taskId]) subtasksMap[taskId] = [];
      const newSub = {
        id: "sub-" + Date.now(),
        title: subtask.title,
        durationMinutes: subtask.durationMinutes || 30,
        status: "PENDING",
        priority: subtask.priority || "MEDIUM"
      };
      subtasksMap[taskId].push(newSub);
      setMockSubtasks(subtasksMap);
      return newSub;
    }
    return request(`/api/tasks/${taskId}/subtasks`, { method: 'POST', body: subtask });
  },
  deleteSubtask: async (taskId, subtaskId) => {
    if (MOCK_MODE) {
      const subtasksMap = getMockSubtasks();
      if (subtasksMap[taskId]) {
        subtasksMap[taskId] = subtasksMap[taskId].filter(s => s.id !== subtaskId);
        setMockSubtasks(subtasksMap);
        return true;
      }
      throw new Error("Subtask not found");
    }
    return request(`/api/tasks/${taskId}/subtasks/${subtaskId}`, { method: 'DELETE' });
  },
  getRiskAssessment: async (taskId) => {
    if (MOCK_MODE) {
      return {
        riskScore: 75,
        explanation: "Remaining steps take 90 mins, and only 45 mins left until deadline. High risk of slippage.",
        suggestedRevisedEta: new Date(Date.now() + 1000 * 60 * 120).toISOString(),
        isOverdue: false
      };
    }
    return request(`/api/tasks/${taskId}/risk-assessment`);
  },
  createRecoveryDraft: async (taskId, revisedEta) => {
    if (MOCK_MODE) {
      return { status: "ok", message: "Apology draft created in your Gmail drafts!" };
    }
    return request(`/api/tasks/${taskId}/create-recovery-draft`, {
      method: 'POST',
      body: { revisedEta }
    });
  },

  // Panic Mode
  startPanic: async (message, attachment, parentTaskId) => {
    if (MOCK_MODE) {
      const sessions = getMockPanicSessions();
      const sessionId = "panic-" + Date.now();
      const sseSessionId = "mock-panic-session-" + Date.now();
      
      const history = [
        { role: 'user', content: message },
        { role: 'assistant', content: "Understood. The Sotera agent core is active. To compile your rescue plan, could you confirm the exact deadline and any specific files or constraints?" }
      ];

      const newSession = {
        id: sessionId,
        title: message.substring(0, 30) + "...",
        status: "QUESTIONING",
        parentTaskId: parentTaskId || null,
        rawInput: message,
        conversationJson: JSON.stringify(history),
        sseSessionId: sseSessionId,
        confirmed: false,
        createdAt: new Date().toISOString()
      };
      
      sessions.push(newSession);
      setMockPanicSessions(sessions);
      
      return {
        ready: false,
        question: "Understood. The Sotera agent core is active. To compile your rescue plan, could you confirm the exact deadline and any specific files or constraints?",
        sessionId: sessionId,
        sseSessionId: sseSessionId,
        status: "QUESTIONING"
      };
    }
    return request('/api/panic/start', { method: 'POST', body: { message, attachment, parentTaskId } });
  },
  replyPanic: async (id, message, attachment) => {
    if (MOCK_MODE) {
      const sessions = getMockPanicSessions();
      const idx = sessions.findIndex(s => s.id === id);
      if (idx !== -1) {
        const session = sessions[idx];
        const history = JSON.parse(session.conversationJson || '[]');
        history.push({ role: 'user', content: message });
        history.push({ role: 'assistant', content: "Perfect! I have everything I need. Generating your rescue plan..." });
        
        session.conversationJson = JSON.stringify(history);
        session.status = "GENERATING";
        
        const mockPlanSubtasks = [
          { id: "sub-p-1", title: "Review critical error logs and identify stacktrace", durationMinutes: 30, status: "PENDING", priority: "CRITICAL" },
          { id: "sub-p-2", title: "Isolate faulty module and draft hotfix patch", durationMinutes: 60, status: "PENDING", priority: "CRITICAL" },
          { id: "sub-p-3", title: "Deploy revision to staging environment", durationMinutes: 30, status: "PENDING", priority: "HIGH" },
          { id: "sub-p-4", title: "Run end-to-end regression validation", durationMinutes: 20, status: "PENDING", priority: "MEDIUM" }
        ];
        
        session.generatedPlanJson = JSON.stringify(mockPlanSubtasks);
        setMockPanicSessions(sessions);
        
        return {
          ready: true,
          summary: session.rawInput,
          sessionId: id,
          sseSessionId: session.sseSessionId,
          status: "GENERATING"
        };
      }
      throw new Error("Session not found");
    }
    return request(`/api/panic/${id}/reply`, { method: 'POST', body: { message, attachment } });
  },
  editPanicPlan: async (id, subtasks) => {
    if (MOCK_MODE) {
      const sessions = getMockPanicSessions();
      const idx = sessions.findIndex(s => s.id === id);
      if (idx !== -1) {
        sessions[idx].generatedPlanJson = JSON.stringify(subtasks);
        setMockPanicSessions(sessions);
        return { status: "success" };
      }
      throw new Error("Session not found");
    }
    return request(`/api/panic/${id}/edit`, { method: 'POST', body: subtasks });
  },
  confirmPanicPlan: async (id) => {
    if (MOCK_MODE) {
      const sessions = getMockPanicSessions();
      const session = sessions.find(s => s.id === id);
      if (session) {
        const tasks = getMockTasks();
        const newTask = {
          id: "task-" + Date.now(),
          title: session.title || "Panic Mitigation Plan",
          description: "Mitigation plan for: " + session.rawInput,
          status: "IN_PROGRESS",
          priority: "CRITICAL",
          deadline: new Date(Date.now() + 86400000).toISOString(),
          createdAt: new Date().toISOString()
        };
        tasks.push(newTask);
        setMockTasks(tasks);

        const subtasksMap = getMockSubtasks();
        const planSubtasks = JSON.parse(session.generatedPlanJson || '[]');
        
        subtasksMap[newTask.id] = planSubtasks.map((s, index) => ({
          id: s.id || `sub-p-${index}-${Date.now()}`,
          title: s.title,
          durationMinutes: s.durationMinutes || 30,
          status: "PENDING",
          priority: s.priority || "CRITICAL"
        }));
        setMockSubtasks(subtasksMap);
        
        session.confirmed = true;
        session.status = "CONFIRMED";
        setMockPanicSessions(sessions);
        return newTask;
      }
      throw new Error("Session not found");
    }
    return request(`/api/panic/${id}/confirm`, { method: 'POST' });
  },
  getPanicSession: async (id) => {
    if (MOCK_MODE) {
      const sessions = getMockPanicSessions();
      const session = sessions.find(s => s.id === id);
      if (!session) throw new Error("Session not found");
      
      const response = {
        id: session.id,
        userId: "mock-user-id",
        rawInput: session.rawInput,
        status: session.status,
        sseSessionId: session.sseSessionId,
        confirmed: session.confirmed,
        createdAt: session.createdAt,
        subtasks: []
      };

      if (session.generatedPlanJson) {
        response.subtasks = JSON.parse(session.generatedPlanJson);
        response.planReady = true;
        
        if (session.status === 'GENERATING') {
          session.status = 'PLAN_READY';
          const idx = sessions.findIndex(s => s.id === id);
          if (idx !== -1) {
            sessions[idx].status = 'PLAN_READY';
            setMockPanicSessions(sessions);
          }
          response.status = 'PLAN_READY';
        }
      } else {
        response.subtasks = [];
        response.planReady = false;
      }
      return response;
    }
    return request(`/api/panic/${id}`);
  },
  getPanicConversation: async (id) => {
    if (MOCK_MODE) {
      const session = getMockPanicSessions().find(s => s.id === id);
      if (session && session.conversationJson) {
        try {
          return JSON.parse(session.conversationJson);
        } catch (e) {
          return [];
        }
      }
      return [];
    }
    return request(`/api/panic/${id}/conversation`);
  },
  getPanicSessions: async () => {
    if (MOCK_MODE) return getMockPanicSessions();
    return request('/api/panic');
  },
  deletePanicSession: async (id) => {
    if (MOCK_MODE) {
      const sessions = getMockPanicSessions().filter(s => s.id !== id);
      setMockPanicSessions(sessions);
      return true;
    }
    return request(`/api/panic/${id}`, { method: 'DELETE' });
  },
  renamePanicSession: async (id, title) => {
    if (MOCK_MODE) {
      const sessions = getMockPanicSessions();
      const idx = sessions.findIndex(s => s.id === id);
      if (idx !== -1) {
        sessions[idx].title = title;
        setMockPanicSessions(sessions);
        return sessions[idx];
      }
      throw new Error("Session not found");
    }
    return request(`/api/panic/${id}/rename`, { method: 'PUT', body: { title } });
  },

  // Notifications
  getNotifications: async () => {
    if (MOCK_MODE) return getMockNotifications();
    return request('/api/notifications');
  },
  markNotificationRead: async (id) => {
    if (MOCK_MODE) {
      const notifs = getMockNotifications();
      const idx = notifs.findIndex(n => n.id === id);
      if (idx !== -1) {
        notifs[idx].read = true;
        setMockNotifications(notifs);
        return notifs[idx];
      }
      throw new Error("Notification not found");
    }
    return request(`/api/notifications/${id}/read`, { method: 'PUT' });
  },

  // Onboarding
  markOnboarded: async () => {
    if (MOCK_MODE) {
      localStorage.setItem('sotera_onboarded', 'true');
      return true;
    }
    return request('/api/settings/onboarded', { method: 'PUT' });
  },

  // SSE Stream URL
  getStreamUrl: (sessionId) => `${API_BASE}/api/agents/stream/${sessionId}`,
};

// Named exports for Settings
export const getSettings = async () => {
  if (MOCK_MODE) return JSON.parse(localStorage.getItem('sotera_mock_preferences') || '{}');
  return api.get('/api/settings');
};

export const updatePreferences = async (prefs) => {
  if (MOCK_MODE) {
    localStorage.setItem('sotera_mock_preferences', JSON.stringify(prefs));
    return prefs;
  }
  return api.put('/api/settings/preferences', prefs);
};

export const markOnboarded = async () => {
  if (MOCK_MODE) {
    localStorage.setItem('sotera_onboarded', 'true');
    return true;
  }
  return api.put('/api/settings/onboarded');
};

// Named exports for Notifications
export const getNotifications = async () => {
  if (MOCK_MODE) return getMockNotifications();
  return api.get('/api/notifications');
};

export const getUnreadCount = async () => {
  if (MOCK_MODE) return { count: getMockNotifications().filter(n => !n.read).length };
  return api.get('/api/notifications/unread-count');
};

export const markRead = async (id) => {
  if (MOCK_MODE) {
    const notifs = getMockNotifications();
    const idx = notifs.findIndex(n => n.id === id);
    if (idx !== -1) {
      notifs[idx].read = true;
      setMockNotifications(notifs);
      return notifs[idx];
    }
    throw new Error("Notification not found");
  }
  return api.put(`/api/notifications/${id}/read`);
};

export const markAllRead = async () => {
  if (MOCK_MODE) {
    const notifs = getMockNotifications().map(n => ({ ...n, read: true }));
    setMockNotifications(notifs);
    return true;
  }
  return api.put('/api/notifications/read-all');
};

