package com.insurewise.repo;

import com.insurewise.model.Resource;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ResourceRepository extends JpaRepository<Resource, Long> {
    List<Resource> findByUserIdOrderByUploadedOnDesc(Long userId);
    Optional<Resource> findByIdAndUserId(Long id, Long userId);
}
