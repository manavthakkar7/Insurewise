package com.insurewise.repo;

import com.insurewise.model.Client;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ClientRepository extends JpaRepository<Client, Long> {
    List<Client> findByUserId(Long userId);
    List<Client> findByFamily_Id(Long familyId);
    Optional<Client> findByIdAndUserId(Long id, Long userId);
}
