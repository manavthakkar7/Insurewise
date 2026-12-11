package com.insurewise.web;

import com.insurewise.model.Reminder;
import com.insurewise.repo.ReminderRepository;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.NotificationJob;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reminders")
public class ReminderController {
    private final ReminderRepository reminders;
    private final NotificationJob job;

    public ReminderController(ReminderRepository reminders, NotificationJob job) {
        this.reminders = reminders; this.job = job;
    }

    @GetMapping
    public List<Reminder> list() { return reminders.findByUserIdOrderByDateAscTimeAsc(CurrentUser.id()); }

    public record ReminderBody(@NotBlank String title, String remindWhen, @NotNull LocalDate date, LocalTime time,
                               Boolean allDay, Long clientId, Long policyId, Boolean done, String note) {}

    @PostMapping
    public Reminder create(@RequestBody @Valid ReminderBody b) {
        Reminder r = new Reminder();
        r.userId = CurrentUser.id();
        r = save(r, b);
        job.runRemindersFor(r.userId);
        return r;
    }

    @PutMapping("/{id}")
    public Reminder update(@PathVariable Long id, @RequestBody @Valid ReminderBody b) {
        Reminder r = find(id);
        r.lastNotifiedOn = null;
        return save(r, b);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable Long id) {
        reminders.delete(find(id));
        return Map.of("deleted", true);
    }

    private Reminder find(Long id) {
        return reminders.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Reminder"));
    }

    private Reminder save(Reminder r, ReminderBody b) {
        r.title = b.title().trim();
        r.remindWhen = b.remindWhen() == null ? "ONCE" : b.remindWhen();
        r.date = b.date();
        r.allDay = Boolean.TRUE.equals(b.allDay()) || b.time() == null;
        r.time = r.allDay ? null : b.time();
        r.clientId = b.clientId();
        r.policyId = b.policyId();
        r.note = b.note() == null || b.note().isBlank() ? null : b.note().trim();
        if (b.done() != null) r.done = b.done();
        return reminders.save(r);
    }
}
