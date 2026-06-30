package com.zerohour.controllers;

import com.zerohour.agents.AgentOrchestrator;
import com.zerohour.agents.PrioritizerAgent;
import com.zerohour.models.CalendarEvent;
import com.zerohour.models.Subtask;
import com.zerohour.models.Task;
import com.zerohour.models.User;
import com.zerohour.services.AuthService;
import com.zerohour.services.CalendarService;
import com.zerohour.services.FirestoreService;
import com.zerohour.services.GeminiService;
import com.zerohour.services.GmailService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * TaskController — REST API for Task CRUD + Agent Pipeline Triggers (F03, F05, F06).
 *
 * Endpoints:
 *   GET    /api/tasks                        — List all tasks for current user
 *   POST   /api/tasks                        — Create task, trigger PlannerAgent
 *   GET    /api/tasks/{id}                   — Get task details
 *   PUT    /api/tasks/{id}                   — Update task fields
 *   DELETE /api/tasks/{id}                   — Delete task + cascade subtasks, calendar, nudges
 *   POST   /api/tasks/{id}/confirm           — Trigger SchedulerAgent + NudgeAgent
 *   POST   /api/tasks/{id}/reprioritize      — Re-trigger PrioritizerAgent on subtasks
 *   GET    /api/tasks/{id}/subtasks           — List subtasks for a task
 *   PUT    /api/tasks/{id}/subtasks/{sid}     — Update individual subtask
 */
@RestController
@RequestMapping("/api/tasks")
public class TaskController {

    private static final Logger log = LoggerFactory.getLogger(TaskController.class);

    @Autowired
    private FirestoreService firestoreService;

    @Autowired
    private AuthService authService;

    @Autowired
    private CalendarService calendarService;

    @Autowired
    private AgentOrchestrator agentOrchestrator;

    @Autowired
    private PrioritizerAgent prioritizerAgent;

    @Autowired
    private GeminiService geminiService;

    @Autowired
    private GmailService gmailService;

    @Autowired
    private ObjectMapper objectMapper;

    // ─── LIST TASKS ────────────────────────────────────────────────────────

    /**
     * GET /api/tasks — List all tasks for current user.
     * Returns tasks ordered by createdAt DESC.
     */
    @GetMapping
    public ResponseEntity<List<Task>> getAllTasks() {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(firestoreService.getTasksByUserId(userId));
    }

    // ─── CREATE TASK ───────────────────────────────────────────────────────

    /**
     * POST /api/tasks — Create a new task and trigger the agent planning pipeline.
     * PlannerAgent → PrioritizerAgent runs async, streamed via SSE.
     *
     * Request:  { "title", "description", "deadline" }
     * Response: { "task", "sessionId" }
     */
    @PostMapping
    public ResponseEntity<Map<String, Object>> createTask(@RequestBody TaskRequest request) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = Task.builder()
                .userId(userId)
                .title(request.getTitle())
                .description(request.getDescription())
                .status("PENDING")
                .priority("MEDIUM")
                .deadline(parseDeadline(request.getDeadline()))
                .createdAt(new Date())
                .finalReminderMinutes(request.getFinalReminderMinutes())
                .build();

        Task saved = firestoreService.saveTask(task);

        // Trigger agent planning pipeline asynchronously
        String sessionId = "task-" + saved.getId();
        agentOrchestrator.runPlanningPipelineAsync(saved.getId(), sessionId);

        // Return task + sessionId so frontend can connect to SSE stream
        Map<String, Object> response = new HashMap<>();
        response.put("task", saved);
        response.put("sessionId", sessionId);
        return ResponseEntity.ok(response);
    }

    // ─── GET TASK ──────────────────────────────────────────────────────────

    /**
     * GET /api/tasks/{id} — Get task details including subtask count.
     */
    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> getTask(@PathVariable String id) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = firestoreService.getTaskById(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }
        if (!task.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        List<Subtask> subtasks = firestoreService.getSubtasksByTaskId(id);
        List<CalendarEvent> calendarEvents = firestoreService.getCalendarEventsByTaskId(id);
        List<com.zerohour.models.Nudge> nudges = firestoreService.getNudgesByTaskId(id);

        Map<String, Object> response = new HashMap<>();
        response.put("task", task);
        response.put("subtasks", subtasks);
        response.put("calendarEvents", calendarEvents);
        response.put("nudges", nudges);
        response.put("subtaskCount", subtasks.size());
        response.put("completedSubtasks", subtasks.stream()
                .filter(s -> "DONE".equals(s.getStatus())).count());
        return ResponseEntity.ok(response);
    }

    // ─── UPDATE TASK ───────────────────────────────────────────────────────

    /**
     * PUT /api/tasks/{id} — Update task fields (title, description, deadline, status, priority).
     */
    @PutMapping("/{id}")
    public ResponseEntity<Task> updateTask(@PathVariable String id, @RequestBody TaskRequest request) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task existing = firestoreService.getTaskById(id);
        if (existing == null) {
            return ResponseEntity.notFound().build();
        }
        if (!existing.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        if (request.getTitle() != null) {
            existing.setTitle(request.getTitle());
        }
        if (request.getDescription() != null) {
            existing.setDescription(request.getDescription());
        }
        if (request.getDeadline() != null) {
            existing.setDeadline(parseDeadline(request.getDeadline()));
        }
        if (request.getStatus() != null) {
            existing.setStatus(request.getStatus());
        }
        if (request.getPriority() != null) {
            existing.setPriority(request.getPriority());
        }

        Task saved = firestoreService.saveTask(existing);
        return ResponseEntity.ok(saved);
    }

    // ─── DELETE TASK ───────────────────────────────────────────────────────

    /**
     * DELETE /api/tasks/{id} — Delete task, cascade subtasks, calendar events, nudges.
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteTask(@PathVariable String id) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task existing = firestoreService.getTaskById(id);
        if (existing == null) {
            return ResponseEntity.notFound().build();
        }
        if (!existing.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        // 1. Get calendar events for task → delete from Google Calendar
        List<CalendarEvent> events = firestoreService.getCalendarEventsByTaskId(id);
        if (events != null) {
            for (CalendarEvent event : events) {
                try {
                    calendarService.deleteCalendarEvent(userId, event.getGoogleEventId());
                } catch (Exception e) {
                    log.warn("Failed to delete calendar event {}: {}", event.getGoogleEventId(), e.getMessage());
                }
            }
        }

        // 2. firestoreService.deleteTask(taskId) — cascades subtasks + nudges
        firestoreService.deleteTask(id);

        return ResponseEntity.noContent().build();
    }

    // ─── CONFIRM TASK ──────────────────────────────────────────────────────

    /**
     * POST /api/tasks/{id}/confirm — Trigger SchedulerAgent + NudgeAgent pipeline.
     * Called when user confirms the AI-generated plan.
     *
     * Response: { "status", "sessionId" }
     */
    @PostMapping("/{id}/confirm")
    public ResponseEntity<Map<String, String>> confirmTask(@PathVariable String id) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = firestoreService.getTaskById(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }
        if (!task.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        // Trigger confirmation pipeline asynchronously
        String sessionId = "confirm-" + id;
        agentOrchestrator.runConfirmationPipelineAsync(id, userId, sessionId);

        Map<String, String> response = new HashMap<>();
        response.put("status", "ok");
        response.put("sessionId", sessionId);
        return ResponseEntity.ok(response);
    }

    // ─── REPRIORITIZE TASK ─────────────────────────────────────────────────

    /**
     * POST /api/tasks/{id}/reprioritize — Re-run PrioritizerAgent on existing subtasks.
     * Useful when user edits subtasks and wants updated priority rankings.
     *
     * Response: { "status", "sessionId", "subtasks" }
     */
    @PostMapping("/{id}/reprioritize")
    public ResponseEntity<Map<String, Object>> reprioritize(@PathVariable String id) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = firestoreService.getTaskById(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }
        if (!task.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        // Get existing subtasks
        List<Subtask> subtasks = firestoreService.getSubtasksByTaskId(id);
        if (subtasks.isEmpty()) {
            Map<String, Object> errorResp = new HashMap<>();
            errorResp.put("error", "No subtasks to reprioritize");
            return ResponseEntity.badRequest().body(errorResp);
        }

        // Run PrioritizerAgent synchronously (it's fast)
        String sessionId = "reprioritize-" + id;
        agentOrchestrator.emit(sessionId, "PrioritizerAgent", "THINKING", "Re-ranking subtasks...");

        List<Subtask> prioritized = prioritizerAgent.prioritize(subtasks, id, sessionId);

        // Save re-prioritized subtasks
        firestoreService.saveAllSubtasks(prioritized);

        // Update parent task priority
        String taskPriority = prioritizerAgent.determineOverallPriority(prioritized, task.getPriority());
        task.setPriority(taskPriority);
        firestoreService.saveTask(task);

        agentOrchestrator.emit(sessionId, "PrioritizerAgent", "DONE", "Re-prioritization complete");

        Map<String, Object> response = new HashMap<>();
        response.put("status", "ok");
        response.put("sessionId", sessionId);
        response.put("subtasks", prioritized);
        return ResponseEntity.ok(response);
    }

    // ─── LIST SUBTASKS ─────────────────────────────────────────────────────

    /**
     * GET /api/tasks/{id}/subtasks — Get all subtasks for a task, ordered by orderIndex.
     */
    @GetMapping("/{id}/subtasks")
    public ResponseEntity<List<Subtask>> getSubtasks(@PathVariable String id) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = firestoreService.getTaskById(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }
        if (!task.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        List<Subtask> subtasks = firestoreService.getSubtasksByTaskId(id);
        return ResponseEntity.ok(subtasks);
    }

    // ─── UPDATE SUBTASK ────────────────────────────────────────────────────

    /**
     * PUT /api/tasks/{id}/subtasks/{subtaskId} — Update a specific subtask.
     * Accepts partial fields: title, durationMinutes, status, priority, orderIndex.
     */
    @PutMapping("/{id}/subtasks/{subtaskId}")
    public ResponseEntity<Map<String, Object>> updateSubtask(
            @PathVariable String id,
            @PathVariable String subtaskId,
            @RequestBody Map<String, Object> updates) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = firestoreService.getTaskById(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }
        if (!task.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        // Verify subtask belongs to this task
        Subtask subtask = firestoreService.getSubtaskById(subtaskId);
        if (subtask == null || !id.equals(subtask.getTaskId())) {
            return ResponseEntity.notFound().build();
        }

        // Apply partial updates
        if (updates.containsKey("title")) subtask.setTitle((String) updates.get("title"));
        if (updates.containsKey("durationMinutes")) subtask.setDurationMinutes((Integer) updates.get("durationMinutes"));
        if (updates.containsKey("status")) subtask.setStatus((String) updates.get("status"));
        if (updates.containsKey("priority")) subtask.setPriority((String) updates.get("priority"));
        if (updates.containsKey("orderIndex")) subtask.setOrderIndex((Integer) updates.get("orderIndex"));
        if (updates.containsKey("priorityReason")) subtask.setPriorityReason((String) updates.get("priorityReason"));

        firestoreService.saveSubtask(subtask);

        // Recalculate parent task status based on all subtasks status
        List<Subtask> allSubtasks = firestoreService.getSubtasksByTaskId(id);
        if (!allSubtasks.isEmpty()) {
            boolean allDone = allSubtasks.stream().allMatch(s -> "DONE".equals(s.getStatus()));
            boolean allPending = allSubtasks.stream().allMatch(s -> "PENDING".equals(s.getStatus()) || s.getStatus() == null);
            
            String newStatus;
            if (allDone) {
                newStatus = "DONE";
            } else if (allPending) {
                newStatus = "PENDING";
            } else {
                newStatus = "IN_PROGRESS";
            }
            
            if (!newStatus.equals(task.getStatus())) {
                task.setStatus(newStatus);
                firestoreService.saveTask(task);
            }
        }

        Map<String, Object> resp = new HashMap<>();
        resp.put("status", "ok");
        resp.put("subtask", subtask);
        resp.put("taskStatus", task.getStatus());
        return ResponseEntity.ok(resp);
    }

    @PostMapping("/{id}/sync-calendar")
    public ResponseEntity<Map<String, String>> syncCalendar(@PathVariable String id) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = firestoreService.getTaskById(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }
        if (!task.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        calendarService.syncCalendarWithDatabase(userId, id);

        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    @PostMapping("/{id}/subtasks")
    public ResponseEntity<Map<String, Object>> addSubtask(
            @PathVariable String id,
            @RequestBody Map<String, Object> body) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = firestoreService.getTaskById(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }
        if (!task.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        String title = (String) body.get("title");
        if (title == null || title.trim().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Subtask title is required"));
        }

        int duration = body.containsKey("durationMinutes") ? ((Number) body.get("durationMinutes")).intValue() : 30;
        String priority = body.containsKey("priority") ? (String) body.get("priority") : "MEDIUM";
        
        // Find highest orderIndex
        List<Subtask> existing = firestoreService.getSubtasksByTaskId(id);
        int maxOrder = existing.stream().mapToInt(Subtask::getOrderIndex).max().orElse(-1);

        Subtask subtask = Subtask.builder()
                .id(UUID.randomUUID().toString())
                .taskId(id)
                .title(title)
                .durationMinutes(duration)
                .orderIndex(maxOrder + 1)
                .status("PENDING")
                .priority(priority)
                .priorityReason("Manually added by user.")
                .build();

        firestoreService.saveSubtask(subtask);

        // Update parent task status if it was DONE
        if ("DONE".equals(task.getStatus())) {
            task.setStatus("IN_PROGRESS");
            firestoreService.saveTask(task);
        }

        return ResponseEntity.ok(Map.of("status", "ok", "subtask", subtask));
    }

    @DeleteMapping("/{id}/subtasks/{subtaskId}")
    public ResponseEntity<Map<String, String>> deleteSubtask(
            @PathVariable String id,
            @PathVariable String subtaskId) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        Task task = firestoreService.getTaskById(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }
        if (!task.getUserId().equals(userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        Subtask subtask = firestoreService.getSubtaskById(subtaskId);
        if (subtask == null || !id.equals(subtask.getTaskId())) {
            return ResponseEntity.notFound().build();
        }

        // Clean up Google Calendar event if scheduled
        if (subtask.getGoogleEventId() != null && !subtask.getGoogleEventId().isEmpty()) {
            calendarService.deleteCalendarEvent(userId, subtask.getGoogleEventId());
        }

        firestoreService.deleteSubtask(subtaskId);

        // Recalculate parent task status based on remaining subtasks
        List<Subtask> remaining = firestoreService.getSubtasksByTaskId(id);
        if (remaining.isEmpty()) {
            task.setStatus("PENDING");
            firestoreService.saveTask(task);
        } else {
            boolean allDone = remaining.stream().allMatch(s -> "DONE".equals(s.getStatus()));
            boolean allPending = remaining.stream().allMatch(s -> "PENDING".equals(s.getStatus()) || s.getStatus() == null);
            String newStatus = allDone ? "DONE" : (allPending ? "PENDING" : "IN_PROGRESS");
            if (!newStatus.equals(task.getStatus())) {
                task.setStatus(newStatus);
                firestoreService.saveTask(task);
            }
        }

        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    // ─── RISK ASSESSMENT & RECOVERY DRAFT ──────────────────────────────────

    /**
     * GET /api/tasks/{id}/risk-assessment
     * Evaluates task urgency, deadline, and incomplete subtasks.
     * Computes a Tactical Risk Score and generates an explainable explanation using Gemini.
     */
    @GetMapping("/{id}/risk-assessment")
    public ResponseEntity<Map<String, Object>> getTaskRiskAssessment(@PathVariable String id) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        Task task = firestoreService.getTask(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }

        List<Subtask> subtasks = firestoreService.getSubtasksByTaskId(id);
        if (subtasks == null) {
            subtasks = new ArrayList<>();
        }

        Date deadline = task.getDeadline();
        long nowMs = System.currentTimeMillis();
        boolean isOverdue = deadline != null && nowMs > deadline.getTime();

        int riskScore = 0;
        long totalIncompleteMinutes = 0;
        for (Subtask st : subtasks) {
            if (!"DONE".equals(st.getStatus())) {
                totalIncompleteMinutes += st.getDurationMinutes();
            }
        }

        if (isOverdue) {
            riskScore = 100;
        } else if (deadline == null) {
            riskScore = 20; // Safe baseline if no deadline is set
        } else {
            long timeRemainingMs = deadline.getTime() - nowMs;
            long timeRemainingMins = timeRemainingMs / (60 * 1000);
            
            if (timeRemainingMins <= 0) {
                riskScore = 95;
            } else {
                double loadRatio = (double) totalIncompleteMinutes / timeRemainingMins;
                if (loadRatio > 1.0) {
                    // Overloaded risk
                    riskScore = (int) Math.min(99, 80 + (loadRatio - 1.0) * 15);
                } else {
                    riskScore = (int) (loadRatio * 75);
                }
            }
        }

        // Apply task priority weight
        if (!isOverdue && "CRITICAL".equals(task.getPriority())) {
            riskScore = Math.min(99, riskScore + 10);
        }

        // Suggested Revised ETA
        long bufferMins = 30;
        long newEtaMs = nowMs + (totalIncompleteMinutes + bufferMins) * 60 * 1000;
        Date suggestedRevisedEta = new Date(newEtaMs);

        // Build Gemini prompt for explanation
        StringBuilder subtasksDesc = new StringBuilder();
        for (Subtask st : subtasks) {
            subtasksDesc.append("- ").append(st.getTitle())
                .append(" (Duration: ").append(st.getDurationMinutes()).append(" mins, ")
                .append("Status: ").append(st.getStatus()).append(")\n");
        }

        String prompt = String.format(
            "You are the Sotera Tactical Risk Assessment AI. Analyze this task's progress:\n" +
            "Task: %s\n" +
            "Description: %s\n" +
            "Priority: %s\n" +
            "Is Overdue: %b\n" +
            "Deadline: %s\n" +
            "Current Time: %s\n" +
            "Total Incomplete Subtask Duration: %d minutes\n" +
            "Incomplete Subtasks List:\n%s\n\n" +
            "We calculated a numeric Tactical Risk Score of %d%%.\n" +
            "Please write a concise explanation (1-3 sentences, maximum 60 words) explaining why this risk level is set. " +
            "Use clean Markdown, direct and authoritative command-room tone, and highlight the core bottleneck.\n" +
            "Your output must be a single JSON object matching this structure: {\"explanation\": \"Your markdown explanation...\"}",
            task.getTitle(),
            task.getDescription() != null ? task.getDescription() : "None",
            task.getPriority(),
            isOverdue,
            deadline != null ? deadline.toString() : "No deadline",
            new Date().toString(),
            totalIncompleteMinutes,
            subtasksDesc.toString(),
            riskScore
        );

        String explanation = "Task is currently nominal.";
        try {
            String geminiResp = geminiService.generateContent(prompt);
            JsonNode root = objectMapper.readTree(geminiResp);
            explanation = root.path("explanation").asText(explanation);
        } catch (Exception e) {
            log.error("Failed to generate risk explanation from Gemini", e);
            explanation = isOverdue 
                ? "The deadline for this operation has already expired with incomplete tasks remaining." 
                : "The incomplete execution load represents a high-density risk relative to the remaining time window.";
        }

        Map<String, Object> response = new HashMap<>();
        response.put("riskScore", riskScore);
        response.put("explanation", explanation);
        response.put("suggestedRevisedEta", suggestedRevisedEta);
        response.put("isOverdue", isOverdue);

        return ResponseEntity.ok(response);
    }

    /**
     * POST /api/tasks/{id}/create-recovery-draft
     * Uses Gemini to draft a context-aware apology email and saves it as a draft in Gmail.
     */
    @PostMapping("/{id}/create-recovery-draft")
    public ResponseEntity<Map<String, Object>> createRecoveryDraft(@PathVariable String id, @RequestBody Map<String, String> bodyReq) {
        String userId = authService.getCurrentUserId();
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        Task task = firestoreService.getTask(id);
        if (task == null) {
            return ResponseEntity.notFound().build();
        }

        User user = firestoreService.getUser(userId);
        if (user == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        String revisedEtaStr = bodyReq.getOrDefault("revisedEta", new Date().toString());

        String prompt = String.format(
            "You are the Sotera Recovery Communication Agent. The task \"%s\" has missed its deadline.\n" +
            "Task: %s\n" +
            "Description: %s\n" +
            "Original Deadline: %s\n" +
            "Revised ETA: %s\n\n" +
            "Generate a professional, apologetic email message to stakeholders or team members. " +
            "Provide:\n" +
            "1. A clear subject line apologizing for the timeline slippage.\n" +
            "2. A brief, polite email body explanation acknowledging the delay and stating the revised ETA (%s).\n" +
            "3. Format the email body using HTML tags like <p>, <br> for professional rendering.\n\n" +
            "Your output must be a single JSON object matching this structure: {\"subject\": \"...\", \"body\": \"...\"}",
            task.getTitle(),
            task.getTitle(),
            task.getDescription() != null ? task.getDescription() : "None",
            task.getDeadline() != null ? task.getDeadline().toString() : "None",
            revisedEtaStr,
            revisedEtaStr
        );

        String subject = "Update: Revised timeline for " + task.getTitle();
        String mailBody = "Apologies for the delay. We are working to resolve the remaining items.";
        try {
            String geminiResp = geminiService.generateContent(prompt);
            JsonNode root = objectMapper.readTree(geminiResp);
            subject = root.path("subject").asText(subject);
            mailBody = root.path("body").asText(mailBody);
        } catch (Exception e) {
            log.error("Failed to generate recovery email from Gemini", e);
        }

        boolean success = gmailService.createRecoveryDraft(user, subject, mailBody);
        if (success) {
            return ResponseEntity.ok(Map.of("status", "ok", "message", "Apology draft created successfully in your Gmail drafts folder!"));
        } else {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to create Gmail draft. Ensure Google integration is active."));
        }
    }

    // ─── HELPER METHODS ────────────────────────────────────────────────────

    private Date parseDeadline(String deadlineStr) {
        if (deadlineStr == null || deadlineStr.isEmpty()) {
            return null;
        }
        try {
            return Date.from(java.time.Instant.parse(deadlineStr));
        } catch (Exception e) {
            try {
                return Date.from(java.time.ZonedDateTime.parse(deadlineStr).toInstant());
            } catch (Exception ex) {
                try {
                    return Date.from(java.time.OffsetDateTime.parse(deadlineStr).toInstant());
                } catch (Exception ex2) {
                    try {
                        return new java.text.SimpleDateFormat("yyyy-MM-dd").parse(deadlineStr);
                    } catch (Exception ex3) {
                        log.error("Failed to parse deadline: {}", deadlineStr, ex3);
                        return null;
                    }
                }
            }
        }
    }

    // ─── REQUEST DTO ───────────────────────────────────────────────────────

    public static class TaskRequest {
        private String title;
        private String description;
        private String deadline;
        private String status;
        private String priority;
        private Integer finalReminderMinutes;

        public TaskRequest() {}

        public String getTitle() { return title; }
        public void setTitle(String title) { this.title = title; }

        public String getDescription() { return description; }
        public void setDescription(String description) { this.description = description; }

        public String getDeadline() { return deadline; }
        public void setDeadline(String deadline) { this.deadline = deadline; }

        public String getStatus() { return status; }
        public void setStatus(String status) { this.status = status; }

        public String getPriority() { return priority; }
        public void setPriority(String priority) { this.priority = priority; }

        public Integer getFinalReminderMinutes() { return finalReminderMinutes; }
        public void setFinalReminderMinutes(Integer finalReminderMinutes) { this.finalReminderMinutes = finalReminderMinutes; }
    }
}
