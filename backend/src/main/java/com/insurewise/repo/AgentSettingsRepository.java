package com.insurewise.repo;

import com.insurewise.model.AgentSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface AgentSettingsRepository extends JpaRepository<AgentSettings, Long> {
    Optional<AgentSettings> findByUserId(Long userId);
}
