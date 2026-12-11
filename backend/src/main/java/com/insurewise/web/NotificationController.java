package com.insurewise.web;

import com.insurewise.model.Notification;
import com.insurewise.repo.NotificationRepository;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.NotificationJob;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
    private final NotificationRepository notifications;
    private final NotificationJob job;

    public NotificationController(NotificationRepository notifications, NotificationJob job) {
        this.notifications = notifications; this.job = job;
    }

    @GetMapping
    public List<Notification> list(@RequestParam(required = false) Boolean unread, @RequestParam(required = false) String type) {
        return notifications.findByUserIdOrderByCreatedAtDesc(CurrentUser.id()).stream()
                .filter(n -> unread == null || !unread || !n.read)
                .filter(n -> type == null || type.equalsIgnoreCase(n.type))
                .toList();
    }

    @GetMapping("/unread-count")
    public Map<String, Object> unreadCount() {
        return Map.of("count", notifications.countByUserIdAndReadFalse(CurrentUser.id()));
    }

    @PostMapping("/{id}/read")
    public Notification read(@PathVariable Long id) {
        Notification n = notifications.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Notification"));
        n.read = true;
        return notifications.save(n);
    }

    @PostMapping("/read-all")
    public Map<String, Object> readAll() {
        List<Notification> list = notifications.findByUserIdOrderByCreatedAtDesc(CurrentUser.id());
        list.forEach(n -> n.read = true);
        notifications.saveAll(list);
        return Map.of("ok", true);
    }

    /** Run the renewal/reminder job now for the current agent. */
    @PostMapping("/run-job")
    public Map<String, Object> runNow() {
        Long uid = CurrentUser.id();
        int created = job.runRenewalsFor(uid) + job.runRemindersFor(uid);
        return Map.of("created", created);
    }
}
