package com.insurewise.repo;

import com.insurewise.model.Nudge;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface NudgeRepository extends JpaRepository<Nudge, Long> {
    List<Nudge> findByUserIdOrderBySentAtDesc(Long userId);
    List<Nudge> findByPolicyIdOrderBySentAtDesc(Long policyId);
}
