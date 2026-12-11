package com.insurewise.service;

import com.insurewise.model.AgentSettings;
import com.insurewise.repo.AgentSettingsRepository;
import org.springframework.stereotype.Service;

@Service
public class SettingsService {
    private final AgentSettingsRepository repo;

    public SettingsService(AgentSettingsRepository repo) { this.repo = repo; }

    public AgentSettings get(Long userId) {
        return repo.findByUserId(userId).orElseGet(() -> {
            AgentSettings s = new AgentSettings();
            s.userId = userId;
            return repo.save(s);
        });
    }

    public AgentSettings save(AgentSettings s) { return repo.save(s); }
}
