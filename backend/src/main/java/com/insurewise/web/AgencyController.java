package com.insurewise.web;

import com.insurewise.model.Agency;
import com.insurewise.model.AgentAgency;
import com.insurewise.repo.AgencyRepository;
import com.insurewise.repo.AgentAgencyRepository;
import com.insurewise.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AgencyController {
    private final AgencyRepository agencies;
    private final AgentAgencyRepository agentAgencies;

    public AgencyController(AgencyRepository agencies, AgentAgencyRepository agentAgencies) {
        this.agencies = agencies; this.agentAgencies = agentAgencies;
    }

    /** Carrier catalog (for dropdowns). */
    @GetMapping("/agencies")
    public List<Agency> catalog() { return agencies.findAllByOrderByNameAsc(); }

    public record AgencyBody(@NotBlank String name, String shortName, String brandColor) {}

    /** Add a carrier that is not in the catalog yet. */
    @PostMapping("/agencies")
    public Agency addCarrier(@RequestBody @Valid AgencyBody b) {
        return agencies.findFirstByNameIgnoreCase(b.name().trim()).orElseGet(() -> {
            Agency a = new Agency();
            a.name = b.name().trim();
            a.shortName = b.shortName() == null || b.shortName().isBlank() ? a.name : b.shortName().trim();
            a.brandColor = b.brandColor() == null ? "#007AFF" : b.brandColor();
            return agencies.save(a);
        });
    }

    @GetMapping("/agent-agencies")
    public List<AgentAgency> mine() { return agentAgencies.findByUserIdOrderByCreatedAtAsc(CurrentUser.id()); }

    public record AgentAgencyBody(@NotNull Long agencyId, @NotBlank String ownedByName, String agentCode) {}

    @PostMapping("/agent-agencies")
    public AgentAgency add(@RequestBody @Valid AgentAgencyBody b) {
        AgentAgency x = new AgentAgency();
        x.userId = CurrentUser.id();
        return save(x, b);
    }

    @PutMapping("/agent-agencies/{id}")
    public AgentAgency update(@PathVariable Long id, @RequestBody @Valid AgentAgencyBody b) {
        return save(find(id), b);
    }

    @DeleteMapping("/agent-agencies/{id}")
    public Map<String, Object> delete(@PathVariable Long id) {
        agentAgencies.delete(find(id));
        return Map.of("deleted", true);
    }

    private AgentAgency find(Long id) {
        return agentAgencies.findById(id).filter(x -> x.userId.equals(CurrentUser.id()))
                .orElseThrow(() -> ApiErrors.notFound("Agency"));
    }

    private AgentAgency save(AgentAgency x, AgentAgencyBody b) {
        x.agency = agencies.findById(b.agencyId()).orElseThrow(() -> new IllegalArgumentException("Unknown agency"));
        x.ownedByName = b.ownedByName().trim();
        x.agentCode = b.agentCode();
        return agentAgencies.save(x);
    }
}
