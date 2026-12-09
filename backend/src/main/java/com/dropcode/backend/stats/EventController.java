package com.dropcode.backend.stats;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.dropcode.backend.security.AbuseGuard;
import com.dropcode.backend.security.ClientIpResolver;
import com.dropcode.backend.stats.Stats.Metric;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * Anonymous app events from the website. Only a daily total is kept: no IP, no device, nothing that
 * points to a person. Today the only event is "the app was opened as an installed app for the first
 * time on this device", which the browser reports once.
 */
@RestController
class EventController {

    enum EventType {
        INSTALLED
    }

    record EventRequest(@NotNull EventType type) {
    }

    private final Stats stats;
    private final AbuseGuard guard;
    private final ClientIpResolver ips;

    EventController(Stats stats, AbuseGuard guard, ClientIpResolver ips) {
        this.stats = stats;
        this.guard = guard;
        this.ips = ips;
    }

    @PostMapping("/api/v1/events")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void record(@Valid @RequestBody EventRequest event, HttpServletRequest http) {
        guard.checkEvent(ips.resolve(http));
        if (event.type() == EventType.INSTALLED) {
            stats.count(Metric.INSTALLS);
        }
    }
}
