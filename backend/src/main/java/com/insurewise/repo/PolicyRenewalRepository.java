package com.insurewise.repo;

import com.insurewise.model.PolicyRenewal;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PolicyRenewalRepository extends JpaRepository<PolicyRenewal, Long> {
    List<PolicyRenewal> findByUserId(Long userId);
}
