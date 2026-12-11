package com.insurewise.repo;

import com.insurewise.model.Policy;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface PolicyRepository extends JpaRepository<Policy, Long> {
    List<Policy> findByUserId(Long userId);
    Optional<Policy> findByIdAndUserId(Long id, Long userId);
    List<Policy> findByUserIdAndExpiryDateBetweenOrderByExpiryDateAsc(Long userId, LocalDate from, LocalDate to);
}
