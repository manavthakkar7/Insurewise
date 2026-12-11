package com.insurewise.service;

import com.insurewise.model.*;
import com.insurewise.repo.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Creates in-app notifications:
 *  - RENEWAL: for every policy expiring within the agent's renewalLeadDays (default 30)
 *  - REMINDER: when a self reminder becomes due
 */
@Service
public class NotificationJob {
    private static final Logger log = LoggerFactory.getLogger(NotificationJob.class);
    private static final DateTimeFormatter DMY = DateTimeFormatter.ofPattern("dd/MM/yy");

    private final UserRepository users;
    private final SettingsService settings;
    private final PolicyRepository policies;
    private final ReminderRepository reminders;
    private final NotificationRepository notifications;
    private final TransactionTemplate tx;

    public NotificationJob(UserRepository users, SettingsService settings, PolicyRepository policies,
                           ReminderRepository reminders, NotificationRepository notifications,
                           PlatformTransactionManager txm) {
        this.tx = new TransactionTemplate(txm);
        this.users = users;
        this.settings = settings;
        this.policies = policies;
        this.reminders = reminders;
        this.notifications = notifications;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Order(100)
    public void onStartup() { runAll(); }

    @Scheduled(cron = "${app.jobs.notifications-cron}")
    public void scheduled() { runAll(); }

    public synchronized void runAll() {
        int created = 0;
        for (User u : users.findAll()) {
            Integer c = tx.execute(st -> runRenewalsFor(u.id) + runRemindersFor(u.id));
            created += c == null ? 0 : c;
        }
        log.info("Notification job finished: {} new notification(s)", created);
    }

    @Transactional
    public int runRenewalsFor(Long userId) {
        AgentSettings s = settings.get(userId);
        if (!s.renewalsEnabled) return 0;
        LocalDate today = LocalDate.now();
        int lead = Math.max(0, s.renewalLeadDays);
        // Dismiss unread renewal notifications that are now outside the (possibly shortened) window
        for (Notification n : notifications.findByUserIdAndTypeAndReadFalse(userId, "RENEWAL")) {
            if (n.policyId == null) continue;
            policies.findById(n.policyId).ifPresent(p -> {
                if (p.expiryDate == null || p.expiryDate.isAfter(today.plusDays(lead)) || p.renewedOn != null && p.renewedOn.isAfter(today.minusDays(1)))
                    notifications.delete(n);
            });
        }
        int created = 0;
        List<Policy> due = policies.findByUserIdAndExpiryDateBetweenOrderByExpiryDateAsc(userId, today, today.plusDays(lead));
        for (Policy p : due) {
            String key = "RENEWAL:" + p.id + ":" + p.expiryDate;
            if (notifications.existsByUserIdAndDedupeKey(userId, key)) continue;
            long days = PolicyStatus.daysLeft(p, today);
            Notification n = new Notification();
            n.userId = userId;
            n.type = "RENEWAL";
            n.title = days == 0 ? "Renewal due today" : "Renewal due in " + days + (days == 1 ? " day" : " days");
            String product = p.productName != null ? p.productName : p.policyType.name();
            n.body = product + " (" + p.agency.name + ") for " + p.client.fullName + " expires on " + DMY.format(p.expiryDate) + ".";
            n.clientId = p.client.id;
            n.policyId = p.id;
            n.deepLink = "/clients/" + p.client.id;
            n.dedupeKey = key;
            notifications.save(n);
            created++;
        }
        return created;
    }

    @Transactional
    public int runRemindersFor(Long userId) {
        AgentSettings s = settings.get(userId);
        if (!s.remindersEnabled) return 0;
        LocalDateTime now = LocalDateTime.now();
        int created = 0;
        for (Reminder r : reminders.findByUserIdOrderByDateAscTimeAsc(userId)) {
            if (r.done) continue;
            LocalDate occurrence = currentOccurrence(r, now.toLocalDate());
            if (occurrence == null) continue;
            LocalTime t = r.allDay || r.time == null ? LocalTime.of(9, 0) : r.time;
            if (now.isBefore(occurrence.atTime(t))) continue;
            if (occurrence.equals(r.lastNotifiedOn)) continue;
            String key = "REMINDER:" + r.id + ":" + occurrence;
            if (!notifications.existsByUserIdAndDedupeKey(userId, key)) {
                Notification n = new Notification();
                n.userId = userId;
                n.type = "REMINDER";
                n.title = "Reminder";
                n.body = r.title + (r.allDay || r.time == null ? " (today)" : " at " + r.time.format(DateTimeFormatter.ofPattern("h:mm a")));
                n.reminderId = r.id;
                n.clientId = r.clientId;
                n.deepLink = r.clientId != null ? "/clients/" + r.clientId : "/reminders";
                n.dedupeKey = key;
                notifications.save(n);
                created++;
            }
            r.lastNotifiedOn = occurrence;
            reminders.save(r);
        }
        return created;
    }

    private static LocalDate currentOccurrence(Reminder r, LocalDate today) {
        if (r.date == null || r.date.isAfter(today)) return null;
        return switch (r.remindWhen == null ? "ONCE" : r.remindWhen) {
            case "DAILY" -> today;
            case "WEEKLY" -> today.getDayOfWeek() == r.date.getDayOfWeek() ? today : null;
            case "MONTHLY" -> {
                int day = Math.min(r.date.getDayOfMonth(), today.lengthOfMonth());
                yield today.getDayOfMonth() == day ? today : null;
            }
            default -> r.date;
        };
    }
}
