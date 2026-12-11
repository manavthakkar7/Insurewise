package com.insurewise.repo;

import com.insurewise.model.AgentAgency;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AgentAgencyRepository extends JpaRepository<AgentAgency, Long> {
    List<AgentAgency> findByUserIdOrderByCreatedAtAsc(Long userId);
}
