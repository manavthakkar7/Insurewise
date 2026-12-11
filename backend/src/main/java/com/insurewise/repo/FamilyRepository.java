package com.insurewise.repo;

import com.insurewise.model.Family;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface FamilyRepository extends JpaRepository<Family, Long> {
    List<Family> findByUserIdOrderByNameAsc(Long userId);
    Optional<Family> findByIdAndUserId(Long id, Long userId);
}
